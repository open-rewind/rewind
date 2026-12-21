// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind

import org.jaudiotagger.audio.AudioFileIO
import org.jaudiotagger.tag.FieldKey
import org.jaudiotagger.tag.TagOptionSingleton
import java.io.File

private const val MAX_LYRIC_BYTES = 1024 * 1024
private val sidecars = listOf("lrc", "ttml", "yrc", "qrc", "krc")
private val taggedAudio = setOf("mp3", "flac", "m4a", "mp4", "ogg", "opus", "wav", "aiff", "wma")

internal fun localLyrics(audio: File): String? {
    val directory = audio.parentFile?.canonicalFile ?: return null
    for (extension in sidecars) {
        val file = File(directory, "${audio.nameWithoutExtension}.$extension")
        if (!file.isFile || !file.canRead() || file.canonicalFile != file) continue
        require(file.length() <= MAX_LYRIC_BYTES) { "歌词文件超过 1 MiB" }
        val text = file.readText().removePrefix("\uFEFF")
        if (text.isNotBlank()) return text
    }
    if (!audio.canRead() || audio.extension.lowercase() !in taggedAudio) return null
    TagOptionSingleton.getInstance().isAndroid = true
    val text = AudioFileIO.read(audio).tag?.getFirst(FieldKey.LYRICS) ?: return null
    require(text.length <= MAX_LYRIC_BYTES) { "内嵌歌词过长" }
    return text.takeIf { it.isNotBlank() }
}
