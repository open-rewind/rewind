// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.ComponentName
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import androidx.test.platform.app.InstrumentationRegistry
import io.github.openrewind.mediaengine.MediaEngineSettings
import com.google.common.util.concurrent.ListenableFuture
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class MediaSessionOwnershipTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val main = Handler(Looper.getMainLooper())

    private fun <T> onMain(action: () -> T): T {
        val task = FutureTask<T> { action() }
        main.post(task)
        return task.get(5, TimeUnit.SECONDS)
    }

    @Test(timeout = 25000)
    fun newOwnerRevokesPreviousCommandsAndKeepsUnscopedControls() {
        val context = instrumentation.targetContext
        val service = ComponentName(context.packageName, "io.github.openrewind.mediaengine.MediaEngineService")
        val futures = mutableListOf<ListenableFuture<MediaController>>()
        val settings = MediaEngineSettings.preferences(context)
        val stopWasConfigured = settings.contains("control.stop")
        val previousStop = settings.getBoolean("control.stop", true)
        fun connect(owner: String?): MediaController {
            val future = onMain {
                MediaController.Builder(context, SessionToken(context, service))
                    .setApplicationLooper(Looper.getMainLooper())
                    .setConnectionHints(Bundle().apply { if (owner != null) putString("openrewind.sessionId", owner) })
                    .buildAsync()
            }
            futures.add(future)
            return future.get(5, TimeUnit.SECONDS)
        }

        try {
            // 无身份控制器遵循用户通知配置；本回归显式启用 STOP，再验证会话归属。
            onMain { MediaEngineSettings.setControl(context, "stop", true) }
            val previous = connect("test.previous.${UUID.randomUUID()}")
            val unscoped = connect(null)
            val revoked = CountDownLatch(1)
            onMain {
                assertTrue(previous.isCommandAvailable(Player.COMMAND_STOP))
                previous.addListener(object : Player.Listener {
                    override fun onAvailableCommandsChanged(commands: Player.Commands) {
                        if (!commands.contains(Player.COMMAND_STOP)) revoked.countDown()
                    }
                })
            }
            val current = connect("test.current.${UUID.randomUUID()}")
            assertTrue("旧会话命令未撤回", revoked.await(5, TimeUnit.SECONDS))
            onMain {
                assertFalse(previous.isCommandAvailable(Player.COMMAND_STOP))
                assertFalse(previous.isCommandAvailable(Player.COMMAND_PLAY_PAUSE))
                assertTrue(current.isConnected)
                assertTrue(current.isCommandAvailable(Player.COMMAND_STOP))
                assertTrue(current.isCommandAvailable(Player.COMMAND_SEEK_TO_NEXT))
                assertTrue(unscoped.isCommandAvailable(Player.COMMAND_STOP))
            }
        } finally {
            onMain {
                futures.forEach(MediaController::releaseFuture)
                val editor = settings.edit()
                if (stopWasConfigured) editor.putBoolean("control.stop", previousStop)
                else editor.remove("control.stop")
                check(editor.commit()) { "恢复测试前通知配置失败" }
            }
        }
    }
}
