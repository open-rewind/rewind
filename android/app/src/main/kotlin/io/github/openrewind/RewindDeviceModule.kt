package io.github.openrewind

import android.content.Intent
import android.content.pm.ActivityInfo
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.WindowManager
import android.view.View
import android.view.WindowInsetsController
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.ReactApplication
import com.facebook.react.uimanager.IllegalViewOperationException
import com.facebook.react.uimanager.UIManagerHelper

class RewindDeviceModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val handler = Handler(Looper.getMainLooper())
    private val timers = mutableMapOf<Int, Runnable>()
    @Volatile private var closed = false
    private val preferences = context.getSharedPreferences(MainActivity::class.java.name, 0)
    override fun getName() = "RewindDevice"

    @ReactMethod
    fun takeSharedText(promise: Promise) {
        handler.post { promise.resolve((context.currentActivity as? MainActivity)?.takeSharedText()) }
    }
    override fun getConstants(): Map<String, Any> {
        val language = when (val stored = preferences.getString("code", null)) {
            "zh_CN", "zh_TW", "zh_HK", "en_US" -> stored
            else -> "zh_CN"
        }
        return mapOf("versionCode" to BuildConfig.VERSION_CODE, "versionName" to BuildConfig.VERSION_NAME,
            "applicationId" to BuildConfig.APPLICATION_ID, "isDebug" to BuildConfig.DEBUG,
            "language" to language)
    }

    @ReactMethod
    fun setLanguageCode(code: String, promise: Promise) {
        if (preferences.edit().putString("code", code).commit()) promise.resolve("200")
        else promise.reject("E_LANGUAGE_WRITE", "语言设置保存失败")
    }

    @ReactMethod
    fun setOrientation(landscape: Boolean) {
        handler.post {
            context.currentActivity?.requestedOrientation = if (landscape) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        }
    }

    @ReactMethod
    fun keepScreenOn(enabled: Boolean) {
        handler.post {
            context.currentActivity?.window?.let {
                if (enabled) it.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else it.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
    }

    @ReactMethod
    @Suppress("DEPRECATION")
    fun setNavigationBarAppearance(light: Boolean) {
        handler.post {
            val view = context.currentActivity?.window?.decorView ?: return@post
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val flag = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                view.windowInsetsController?.setSystemBarsAppearance(if (light) flag else 0, flag)
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val flag = View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                view.systemUiVisibility = (view.systemUiVisibility and flag.inv()) or (if (light) flag else 0)
            }
        }
    }

    @ReactMethod
    @Suppress("DEPRECATION")
    fun setModalAppearance(tag: Double, light: Boolean) {
        handler.post {
            val view = try {
                UIManagerHelper.getUIManagerForReactTag(context, tag.toInt())?.resolveView(tag.toInt())
            } catch (_: IllegalViewOperationException) {
                // 主线程处理 onShow 前弹层可能已关闭。
                null
            } ?: return@post
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val flags = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                    WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                view.windowInsetsController?.setSystemBarsAppearance(if (light) flags else 0, flags)
            } else {
                val root = view.rootView
                val flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or
                    (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0)
                root.systemUiVisibility = (root.systemUiVisibility and flags.inv()) or (if (light) flags else 0)
            }
        }
    }

    @ReactMethod
    fun restart() {
        handler.post {
            val activity = context.currentActivity ?: return@post
            activity.startActivity(Intent.makeRestartActivityTask(activity.componentName))
            Runtime.getRuntime().exit(0)
        }
    }

    @ReactMethod
    fun close() {
        handler.post {
            context.currentActivity?.finishAndRemoveTask()
        }
    }

    @ReactMethod
    fun showDevMenu() {
        handler.post { (context.applicationContext as ReactApplication).reactHost?.devSupportManager?.showDevOptionsDialog() }
    }

    @ReactMethod
    fun setTimeout(id: Double, milliseconds: Double) {
        handler.post {
            if (closed) return@post
            val key = id.toInt()
            timers.remove(key)?.let { handler.removeCallbacks(it) }
            val task = Runnable {
                timers.remove(key)
                if (context.hasActiveReactInstance()) context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("backgroundTimer.timeout", key)
            }
            timers[key] = task
            handler.postDelayed(task, milliseconds.toLong())
        }
    }

    @ReactMethod fun clearTimeout(id: Double) {
        handler.post { timers.remove(id.toInt())?.let { handler.removeCallbacks(it) } }
    }

    @ReactMethod fun addListener(name: String) {}
    @ReactMethod fun removeListeners(count: Double) {}

    override fun invalidate() {
        closed = true
        handler.post {
            handler.removeCallbacksAndMessages(null)
            timers.clear()
            context.currentActivity?.window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        super.invalidate()
    }
}
