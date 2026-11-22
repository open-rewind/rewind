// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.media.audiofx.AudioEffect
import android.os.Handler
import android.os.Looper
import com.facebook.react.bridge.Callback
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import io.github.openrewind.mediaengine.MediaEngineCache
import io.github.openrewind.mediaengine.MediaEngineSettings

class RewindAudioControlsModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val volume = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val main = Handler(Looper.getMainLooper())
    private val tasks = RewindTaskQueue()
    @Volatile private var closed = false
    override fun getName() = "RewindAudioControls"

    @ReactMethod fun getSystemVolume(callback: Callback) {
        callback.invoke(null, Arguments.createMap().apply { putDouble("volume", volume.getStreamVolume(AudioManager.STREAM_MUSIC).toDouble()) })
    }
    @ReactMethod fun setSystemVolume(value: Double) {
        require(value.isFinite()) { "系统音量无效" }
        volume.setStreamVolume(AudioManager.STREAM_MUSIC, value.toInt(), 0)
    }
    @ReactMethod fun showSystemStreamVolumeUI() {
        volume.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_SAME, AudioManager.FLAG_SHOW_UI)
    }
    @ReactMethod fun openEqualizer(promise: Promise) {
        main.post {
            if (closed) { promise.reject("E_MODULE_CLOSED", "原生模块已关闭"); return@post }
            try {
                val activity = context.currentActivity ?: throw IllegalStateException("当前页面不可用")
                val intent = Intent(AudioEffect.ACTION_DISPLAY_AUDIO_EFFECT_CONTROL_PANEL)
                    .putExtra(AudioEffect.EXTRA_PACKAGE_NAME, context.packageName)
                    .putExtra(AudioEffect.EXTRA_CONTENT_TYPE, AudioEffect.CONTENT_TYPE_MUSIC)
                MediaEngineSettings.audioSessionId?.takeIf { it > 0 }?.let { intent.putExtra(AudioEffect.EXTRA_AUDIO_SESSION, it) }
                activity.startActivityForResult(intent, 0)
                promise.resolve(null)
            } catch (error: ActivityNotFoundException) {
                promise.reject("E_EQUALIZER_UNAVAILABLE", "设备未提供均衡器", error)
            } catch (error: Exception) { promise.reject("E_EQUALIZER", error) }
        }
    }
    @ReactMethod fun configureCacheSize(megabytes: Double, promise: Promise) =
        tasks.execute(promise, "E_CACHE_SIZE", "设置缓存上限失败") { MediaEngineCache.configure(context, megabytes); null }
    @ReactMethod fun getCacheLimit(promise: Promise) =
        tasks.execute(promise, "E_CACHE_SIZE", "读取缓存上限失败") { MediaEngineCache.limit(context) }
    @ReactMethod fun getCacheSize(promise: Promise) =
        tasks.execute(promise, "E_CACHE_SIZE", "读取缓存大小失败") { MediaEngineCache.size(context).toDouble() }
    @ReactMethod fun clearCache(promise: Promise) =
        tasks.execute(promise, "E_CACHE_CLEAR", "清理音频缓存失败") { MediaEngineCache.clear(context); null }
    @ReactMethod fun setHandleAudioFocus(enabled: Boolean) = MediaEngineSettings.setAudioFocus(context, enabled)
    @ReactMethod fun enableControl(name: String, enabled: Boolean) = MediaEngineSettings.setControl(context, name, enabled)

    override fun invalidate() {
        closed = true
        tasks.close()
        super.invalidate()
    }
}
