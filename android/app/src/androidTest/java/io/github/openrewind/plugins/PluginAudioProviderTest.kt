// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.io.FileNotFoundException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class PluginAudioProviderTest {
    @Test(timeout = 15000)
    fun revokingPreviousSessionKeepsCurrentSessionGrantForTheSameFile() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val context = instrumentation.targetContext
        val recipient = instrumentation.context
        // API 24 的测试 Context 合成 ApplicationInfo，uid 为 0；权限检查须使用安装包的真实 UID。
        val recipientUid = context.packageManager.getApplicationInfo(recipient.packageName, 0).uid
        assertTrue("授权接收包须使用应用 UID", recipientUid >= android.os.Process.FIRST_APPLICATION_UID)
        assertNotEquals("授权接收包须使用独立 UID", context.applicationInfo.uid, recipientUid)
        val file = File.createTempFile("plugin-audio-test-", ".bin", context.cacheDir)
        val bytes = byteArrayOf(0, 1, 2, 3, 127, -1)
        val grants = mutableListOf<Uri>()
        val executor = Executors.newFixedThreadPool(2)
        fun permission(uri: Uri, flag: Int = Intent.FLAG_GRANT_READ_URI_PERMISSION) =
            context.checkUriPermission(uri, -1, recipientUid, flag)
        fun read(uri: Uri) = requireNotNull(context.contentResolver.openInputStream(uri)).use { it.readBytes() }

        try {
            file.writeBytes(bytes)
            fun grant() = PluginAudioProvider.grant(context, recipient.packageName, Uri.fromFile(file)).also(grants::add)
            val previous = grant()
            val current = grant()
            assertNotEquals(previous, current)
            assertEquals(PackageManager.PERMISSION_GRANTED, permission(previous))
            assertEquals(PackageManager.PERMISSION_GRANTED, permission(current))
            assertEquals(PackageManager.PERMISSION_DENIED, permission(current, Intent.FLAG_GRANT_WRITE_URI_PERMISSION))
            assertArrayEquals(bytes, read(previous))

            // 同一底层文件使用不同会话 URI；旧会话重复释放可与新会话读取并发。
            val start = CountDownLatch(1)
            val revokePrevious = executor.submit {
                assertTrue(start.await(5, TimeUnit.SECONDS))
                repeat(16) { PluginAudioProvider.revoke(context, previous) }
            }
            val readCurrent = executor.submit {
                assertTrue(start.await(5, TimeUnit.SECONDS))
                repeat(16) { assertArrayEquals(bytes, read(current)) }
            }
            start.countDown()
            revokePrevious.get(5, TimeUnit.SECONDS)
            readCurrent.get(5, TimeUnit.SECONDS)

            assertEquals(PackageManager.PERMISSION_DENIED, permission(previous))
            assertThrows(FileNotFoundException::class.java) { read(previous) }
            assertEquals(PackageManager.PERMISSION_GRANTED, permission(current))
            assertArrayEquals(bytes, read(current))
            PluginAudioProvider.revoke(context, current)
            assertEquals(PackageManager.PERMISSION_DENIED, permission(current))
            assertThrows(FileNotFoundException::class.java) { read(current) }
        } finally {
            executor.shutdownNow()
            grants.forEach { PluginAudioProvider.revoke(context, it) }
            file.delete()
        }
    }
}
