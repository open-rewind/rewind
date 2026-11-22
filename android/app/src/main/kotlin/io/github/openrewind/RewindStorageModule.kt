package io.github.openrewind

import android.system.Os
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class RewindStorageModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val tasks = RewindTaskQueue()
    override fun getName() = "RewindStorage"

    override fun getConstants(): Map<String, Any> = mapOf(
        "externalFilesDir" to requireNotNull(context.getExternalFilesDir(null)).absolutePath,
        "externalCacheDir" to requireNotNull(context.externalCacheDir).absolutePath,
    )

    override fun invalidate() {
        tasks.close()
        super.invalidate()
    }

    @ReactMethod
    fun replaceFile(source: String, destination: String, promise: Promise) {
        tasks.execute(promise, "E_FILE_WRITE", "保存文件失败") {
            Os.rename(source, destination)
            null
        }
    }

    @ReactMethod
    fun commitPlaylist(promise: Promise) {
        tasks.execute(promise, "E_PLAYLIST_WRITE", "保存歌单失败") {
            val file = java.io.File(context.getExternalFilesDir(null), "playlist/playlist.json")
            Os.rename(file.path + ".writing", file.path)
            null
        }
    }
}
