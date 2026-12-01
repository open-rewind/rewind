// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.SystemClock
import android.util.Log
import android.view.KeyEvent
import android.view.accessibility.AccessibilityNodeInfo
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** 通过真实 RN 页面操作插件管理，验收 standalone Hermes 中独立包的加载和回收。 */
class CompletePluginRuntimeTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private val driver = "test.openrewind.runtime-driver"
    private val fixture = "test.openrewind.runtime-fixture"
    private val copied = mutableListOf<File>()

    private fun nodes(): List<AccessibilityNodeInfo> {
        val root = instrumentation.uiAutomation.rootInActiveWindow ?: return emptyList()
        val result = mutableListOf<AccessibilityNodeInfo>()
        fun visit(node: AccessibilityNodeInfo) {
            result.add(node)
            for (index in 0 until node.childCount) node.getChild(index)?.let(::visit)
        }
        visit(root)
        return result
    }

    private fun named(name: String) = nodes().filter {
        it.isVisibleToUser && (it.contentDescription?.toString() == name || it.text?.toString() == name)
    }

    private fun await(description: String, check: () -> Boolean) {
        val started = SystemClock.elapsedRealtime()
        while (SystemClock.elapsedRealtime() - started < 20_000) {
            if (check()) { Log.i("RewindPluginTest", "通过：$description"); return }
            SystemClock.sleep(100)
        }
        val visible = nodes().filter { it.isVisibleToUser }.mapNotNull {
            (it.contentDescription ?: it.text)?.toString()?.takeIf(String::isNotBlank)
        }.distinct().take(60)
        throw AssertionError("等待超时：$description；当前界面：$visible")
    }

    private fun text(name: String) = await(name) { named(name).isNotEmpty() }
    private fun absent(name: String) = await("移除 $name") { named(name).isEmpty() }

    private fun click(name: String) {
        text(name)
        val target = named(name).firstNotNullOfOrNull { match ->
            generateSequence(match) { it.parent }.firstOrNull { it.isClickable && it.isEnabled }
        }
        assertTrue("控件无法点击：$name", target?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true)
    }

    private fun reveal(vararg names: String): String {
        var match: String? = null
        var lastScroll = 0L
        await("滚动查找 ${names.joinToString(" / ")}") {
            match = names.firstOrNull { named(it).isNotEmpty() }
            if (match != null) return@await true
            val now = SystemClock.elapsedRealtime()
            if (now - lastScroll >= 350) {
                nodes().firstOrNull { it.isVisibleToUser && it.isScrollable }
                    ?.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)
                lastScroll = now
            }
            false
        }
        return requireNotNull(match)
    }

    private fun home() {
        repeat(10) {
            if (named("更多操作").isNotEmpty() && named("主页").isNotEmpty()) return
            instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK)
            SystemClock.sleep(350)
        }
        text("更多操作")
    }

    private fun extensions() {
        home()
        click("更多操作")
        click("设置")
        click(reveal("音源与插件"))
    }

    private fun manager() {
        extensions()
        click(reveal("插件管理"))
        text("安装插件")
        text("内置插件")
    }

    private fun install(id: String) {
        Log.i("RewindPluginTest", "经 ACTION_VIEW 安装 $id")
        val file = File(context.cacheDir, "$id.orp")
        instrumentation.context.assets.open("runtime-fixtures/$id.orp").use { input ->
            file.outputStream().use { output -> input.copyTo(output) }
        }
        copied.add(file)
        context.startActivity(Intent(Intent.ACTION_VIEW).setComponent(ComponentName(context.packageName, "${context.packageName}.MainActivity"))
            .setDataAndType(Uri.fromFile(file), "application/octet-stream")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
    }

    private fun control() {
        if (named("测试打开页面").isNotEmpty()) return
        extensions()
        click(reveal("测试控制"))
        text("测试打开页面")
    }

    private fun inspectSearchSource(installed: Boolean) {
        home()
        click("搜索")
        click("搜索音乐")
        click("搜索范围 · 全部音源")
        text("全部音源")
        if (installed) text("社区试听音源") else absent("社区试听音源")
        instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK)
        click("返回")
        text("更多操作")
        absent("搜索范围 · 全部音源")
    }

    private fun writeAudio() {
        val file = File(requireNotNull(context.externalCacheDir), "rewind-sdk-tone.wav")
        val samples = 8_000 * 8
        val bytes = ByteBuffer.allocate(44 + samples * 2).order(ByteOrder.LITTLE_ENDIAN)
        bytes.put("RIFF".toByteArray()).putInt(36 + samples * 2)
        bytes.put("WAVEfmt ".toByteArray()).putInt(16)
        bytes.putShort(1).putShort(1).putInt(8_000).putInt(16_000).putShort(2).putShort(16)
        bytes.put("data".toByteArray()).putInt(samples * 2)
        file.writeBytes(bytes.array())
        copied.add(file)
    }

    @Test(timeout = 180_000) fun installedReactPluginRendersHooksImageAndReleasesContributions() {
        var completed = false
        try {
            writeAudio()
            install(driver)
            text("测试打开页面")
            manager()
            control()
            click("测试重置记录")
            text("测试已重置")
            text("测试运行次数 0")

            install(fixture)
            text("测试运行次数 1")
            text("测试贡献数量 1")
            text("测试页面数量 1")
            assertEquals("首次安装应有一个插槽贡献", 1, named("测试唯一贡献").size)
            click("测试音源播放")
            text("测试播放完成")
            click("暂停")
            text("播放")
            inspectSearchSource(true)
            click("资料库")
            click("播放列表")
            click(reveal("Rewind SDK Playlist"))
            text("返回")
            text("Rewind SDK Tone")
            control()
            click("测试打开页面")
            text("测试计数 0")
            text("测试图片已加载")
            click("测试增加计数")
            text("测试计数 1")

            control()
            click("测试发送事件")
            text("测试发送完成")
            text("测试事件响应 1")
            click("测试停用插件")
            text("测试停用完成")
            text("测试卸载次数 1")
            text("测试贡献数量 0")
            text("测试页面数量 0")
            absent("测试页面")
            absent("测试唯一贡献")
            click("测试发送事件")
            text("测试发送完成")
            text("测试事件响应 1")

            click("测试启用插件")
            text("测试启用完成")
            text("测试运行次数 2")
            text("测试贡献数量 1")
            text("测试页面数量 1")
            assertEquals("重启用不应留下重复贡献", 1, named("测试唯一贡献").size)
            click("测试打开页面")
            text("测试计数 0")
            text("测试图片已加载")
            control()
            click("测试发送事件")
            text("测试发送完成")
            text("测试事件响应 2")

            click("测试卸载插件")
            text("测试卸载完成")
            text("测试卸载次数 2")
            text("测试贡献数量 0")
            text("测试页面数量 0")
            absent("测试页面")
            absent("测试唯一贡献")
            click("测试发送事件")
            text("测试发送完成")
            text("测试事件响应 2")
            inspectSearchSource(false)
            control()
            click("测试卸载控制插件")
            absent("测试控制")
            await("测试包安装记录已删除") {
                listOf(driver, fixture).none { File(context.filesDir, "plugins-v1/$it.json").exists() }
            }
            completed = true
        } finally {
            if (!completed) {
                try {
                    if (File(context.filesDir, "plugins-v1/$driver.json").exists()) {
                        control()
                        click("测试重置记录")
                        text("测试已重置")
                        click("测试卸载控制插件")
                        absent("测试控制")
                    }
                } catch (error: Throwable) { Log.e("RewindPluginTest", "测试插件清理未完成", error) }
            }
            copied.forEach { it.delete() }
        }
    }
}
