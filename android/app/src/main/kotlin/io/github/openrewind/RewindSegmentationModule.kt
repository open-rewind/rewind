package io.github.openrewind

import com.facebook.react.bridge.*
import com.hankcs.hanlp.dictionary.stopword.CoreStopWordDictionary
import com.hankcs.hanlp.seg.Other.DoubleArrayTrieSegment

class RewindSegmentationModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val tasks = RewindTaskQueue()
    private val segmenter by lazy { DoubleArrayTrieSegment().enablePartOfSpeechTagging(true) }

    override fun getName() = "RewindSegmentation"

    @ReactMethod
    fun segment(texts: ReadableArray, promise: Promise) {
        val comments = (0 until texts.size()).map { texts.getString(it)!! }
        tasks.execute(promise, "E_SEGMENTATION", "评论分词失败") {
            val words = linkedSetOf<String>()
            for (comment in comments) {
                for (term in segmenter.seg(comment)) {
                    val word = term.word
                    if (word.any { it.isLetterOrDigit() } && !CoreStopWordDictionary.contains(word)) words.add(word)
                }
            }
            Arguments.fromList(words.toList())
        }
    }

    override fun invalidate() { tasks.close(); super.invalidate() }
}
