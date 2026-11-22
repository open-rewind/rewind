// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind

import com.facebook.react.bridge.Promise
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

internal class RewindTaskQueue {
    private val executor = Executors.newSingleThreadExecutor()
    private val pending = ConcurrentHashMap.newKeySet<Promise>()
    @Volatile private var closed = false

    fun execute(promise: Promise, code: String, message: String, operation: () -> Any?) {
        pending.add(promise)
        if (closed) {
            if (pending.remove(promise)) promise.reject("E_MODULE_CLOSED", "原生模块已关闭")
            return
        }
        try {
            executor.execute {
                try {
                    val value = operation()
                    if (pending.remove(promise)) promise.resolve(value)
                } catch (error: Exception) {
                    if (pending.remove(promise)) promise.reject(code, message, error)
                }
            }
        } catch (error: RejectedExecutionException) {
            if (pending.remove(promise)) promise.reject("E_MODULE_CLOSED", "原生模块已关闭", error)
        }
    }

    fun close() {
        closed = true
        for (promise in pending) {
            if (pending.remove(promise)) promise.reject("E_MODULE_CLOSED", "原生模块已关闭")
        }
        executor.shutdownNow()
    }
}
