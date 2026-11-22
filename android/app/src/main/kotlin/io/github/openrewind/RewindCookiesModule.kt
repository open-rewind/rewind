package io.github.openrewind

import android.webkit.CookieManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import com.facebook.react.bridge.*

class RewindCookiesModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val main = Handler(Looper.getMainLooper())
    private val pending = mutableSetOf<Promise>()
    @Volatile private var closed = false
    override fun getName() = "RewindCookies"

    private fun run(promise: Promise, operation: () -> Unit) {
        main.post {
            if (closed) promise.reject("E_MODULE_CLOSED", "原生模块已关闭")
            else {
                pending.add(promise)
                try { operation() }
                catch (error: Exception) { reject(promise, "E_COOKIE", "Cookie 操作失败", error) }
            }
        }
    }

    private fun resolve(promise: Promise, value: Any?) {
        if (pending.remove(promise)) promise.resolve(value)
    }

    private fun reject(promise: Promise, code: String, message: String, error: Exception? = null) {
        if (pending.remove(promise)) promise.reject(code, message, error)
    }

    @ReactMethod
    fun get(url: String, promise: Promise) {
        run(promise) {
            val result = Arguments.createMap()
            CookieManager.getInstance().getCookie(url)?.split(';')?.forEach { entry ->
                val separator = entry.indexOf('=')
                if (separator > 0) {
                    val name = entry.substring(0, separator).trim()
                    result.putMap(name, Arguments.createMap().apply { putString("name", name); putString("value", entry.substring(separator + 1)) })
                }
            }
            resolve(promise, result)
        }
    }

    @ReactMethod
    fun set(url: String, cookie: ReadableMap, promise: Promise) {
        val header = StringBuilder().append(cookie.getString("name")).append('=').append(cookie.getString("value"))
        for (attribute in listOf("domain", "path", "expires")) {
            if (cookie.hasKey(attribute)) header.append("; ").append(attribute).append('=').append(cookie.getString(attribute))
        }
        if (cookie.hasKey("secure") && cookie.getBoolean("secure")) header.append("; Secure")
        if (cookie.hasKey("httpOnly") && cookie.getBoolean("httpOnly")) header.append("; HttpOnly")
        run(promise) {
            val manager = CookieManager.getInstance()
            manager.setCookie(url, header.toString()) { success ->
                manager.flush()
                if (success) resolve(promise, true) else reject(promise, "E_COOKIE_WRITE", "登录 Cookie 保存失败")
            }
        }
    }

    @ReactMethod
    fun setFromResponse(url: String, header: String, promise: Promise) {
        run(promise) {
            val cookies = header.split(';').filter { it.contains('=') }
            val manager = CookieManager.getInstance()
            var remaining = cookies.size
            var failed = false
            if (remaining == 0) { reject(promise, "E_COOKIE_EMPTY", "登录 Cookie 为空"); return@run }
            for (cookie in cookies) manager.setCookie(url, cookie.trim()) { success ->
                failed = failed || !success
                remaining--
                if (remaining == 0) {
                    manager.flush()
                    if (failed) reject(promise, "E_COOKIE_WRITE", "登录 Cookie 保存失败") else resolve(promise, true)
                }
            }
        }
    }

    @ReactMethod
    fun clear(url: String, promise: Promise) {
        run(promise) {
            val uri = Uri.parse(url)
            val host = requireNotNull(uri.host) { "Cookie 地址缺少域名" }
            require(uri.scheme == "https" || uri.scheme == "http") { "Cookie 地址无效" }
            val manager = CookieManager.getInstance()
            val names = manager.getCookie(url)?.split(';')?.mapNotNull {
                it.substringBefore('=', "").trim().takeIf(String::isNotEmpty)
            }?.distinct().orEmpty()
            if (names.isEmpty()) { resolve(promise, true); return@run }
            val labels = host.split('.')
            val domains = (0 until (labels.size - 1).coerceAtLeast(1)).map { labels.drop(it).joinToString(".") }
            val path = uri.path.orEmpty().ifEmpty { "/" }
            val paths = linkedSetOf("/", path)
            path.indices.filter { path[it] == '/' }.forEach {
                paths.add(path.substring(0, it + 1))
                if (it > 0) paths.add(path.substring(0, it))
            }
            val headers = names.flatMap { name -> paths.flatMap { cookiePath ->
                val expired = "$name=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=$cookiePath"
                listOf(expired) + domains.map { "$expired; Domain=$it" }
            } }
            var remaining = headers.size
            for (header in headers) manager.setCookie(url, header) {
                remaining--
                if (remaining == 0) {
                    manager.flush()
                    if (manager.getCookie(url).isNullOrBlank()) resolve(promise, true)
                    else reject(promise, "E_COOKIE_CLEAR", "登录 Cookie 清理失败")
                }
            }
        }
    }

    override fun invalidate() {
        closed = true
        main.post {
            pending.toList().forEach { reject(it, "E_MODULE_CLOSED", "原生模块已关闭") }
        }
        super.invalidate()
    }
}
