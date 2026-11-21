// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
#include <jni.h>
#include <stdint.h>
#include <stdlib.h>
#include <time.h>
#include "quickjs.h"

typedef struct {
    JNIEnv *env;
    jobject cancellation;
    jmethodID is_cancelled;
    int64_t deadline;
    jobject http;
    jmethodID get;
    jmethodID storage;
} Execution;

static int64_t millis(void) {
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    return (int64_t)now.tv_sec * 1000 + now.tv_nsec / 1000000;
}

static int interrupted(JSRuntime *runtime, void *opaque) {
    Execution *run = opaque;
    return millis() >= run->deadline ||
        (*run->env)->CallBooleanMethod(run->env, run->cancellation, run->is_cancelled);
}

static JSValue host_call(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv, int storage) {
    Execution *run = JS_GetContextOpaque(ctx);
    JNIEnv *env = run->env;
    if (argc != 1 || !JS_IsString(argv[0])) return JS_ThrowTypeError(ctx, "expected string");
    size_t length;
    const char *url = JS_ToCStringLen(ctx, &length, argv[0]);
    if (!url) return JS_EXCEPTION;
    if (length > (storage ? 4 * 1024 * 1024 : 8192) || interrupted(JS_GetRuntime(ctx), run)) {
        JS_FreeCString(ctx, url);
        return JS_ThrowRangeError(ctx, "request too long or interrupted");
    }
    jbyteArray input = (*env)->NewByteArray(env, (jsize)length);
    if (!input) { JS_FreeCString(ctx, url); return JS_ThrowOutOfMemory(ctx); }
    (*env)->SetByteArrayRegion(env, input, 0, (jsize)length, (const jbyte *)url);
    JS_FreeCString(ctx, url);
    jbyteArray response = (*env)->CallObjectMethod(env, run->http, storage ? run->storage : run->get, input);
    (*env)->DeleteLocalRef(env, input);
    if (!response || (*env)->ExceptionCheck(env)) {
        (*env)->ExceptionClear(env);
        return JS_ThrowInternalError(ctx, "host request failed");
    }
    jsize size = (*env)->GetArrayLength(env, response);
    jbyte *bytes = (*env)->GetByteArrayElements(env, response, NULL);
    JSValue value = bytes ? JS_NewStringLen(ctx, (const char *)bytes, size) : JS_ThrowOutOfMemory(ctx);
    if (bytes) (*env)->ReleaseByteArrayElements(env, response, bytes, JNI_ABORT);
    (*env)->DeleteLocalRef(env, response);
    return value;
}

JNIEXPORT jbyteArray JNICALL
Java_io_github_openrewind_plugins_SourceRuntime_evaluate(JNIEnv *env, jobject self,
        jbyteArray input, jobject cancellation, jint timeout_ms, jobject http) {
    jsize size = (*env)->GetArrayLength(env, input);
    jclass error = (*env)->FindClass(env, "java/lang/IllegalArgumentException");
    jclass flag = (*env)->GetObjectClass(env, cancellation);
    Execution run = {env, cancellation, (*env)->GetMethodID(env, flag, "get", "()Z"),
                     millis() + timeout_ms, http, NULL, NULL};
    JSRuntime *rt = JS_NewRuntime();
    if (!rt) { (*env)->ThrowNew(env, error, "QuickJS runtime allocation failed"); return NULL; }
    JS_SetMemoryLimit(rt, 96 * 1024 * 1024);
    JS_SetMaxStackSize(rt, 512 * 1024);
    JS_SetInterruptHandler(rt, interrupted, &run);
    JSContext *ctx = JS_NewContext(rt);
    jbyteArray output = NULL;
    char *script = malloc((size_t)size + 1);
    if (!ctx || !script) {
        (*env)->ThrowNew(env, error, "QuickJS context allocation failed");
        goto cleanup;
    }
    if (http) {
        jclass bridge = (*env)->GetObjectClass(env, http);
        run.get = (*env)->GetMethodID(env, bridge, "get", "([B)[B");
        run.storage = (*env)->GetMethodID(env, bridge, "storage", "([B)[B");
        JS_SetContextOpaque(ctx, &run);
        JSValue global = JS_GetGlobalObject(ctx);
        JS_SetPropertyStr(ctx, global, "__rewindHttpGet", JS_NewCFunctionMagic(ctx, host_call, "get", 1, JS_CFUNC_generic_magic, 0));
        JS_SetPropertyStr(ctx, global, "__rewindStorage", JS_NewCFunctionMagic(ctx, host_call, "storage", 1, JS_CFUNC_generic_magic, 1));
        JS_FreeValue(ctx, global);
    }
    (*env)->GetByteArrayRegion(env, input, 0, size, (jbyte *)script);
    script[size] = 0;
    JSValue result = JS_Eval(ctx, script, size, "source.js", JS_EVAL_TYPE_GLOBAL);
    int state = JS_PromiseState(ctx, result);
    while (state == JS_PROMISE_PENDING) {
        JSContext *job_ctx = ctx;
        int jobs = JS_ExecutePendingJob(rt, &job_ctx);
        if (jobs <= 0 || interrupted(rt, &run)) {
            JS_FreeValue(ctx, result);
            result = JS_ThrowInternalError(ctx, "source operation interrupted or unresolved");
            break;
        }
        state = JS_PromiseState(ctx, result);
    }
    if (state == JS_PROMISE_FULFILLED || state == JS_PROMISE_REJECTED) {
        JSValue settled = JS_PromiseResult(ctx, result);
        JS_FreeValue(ctx, result);
        result = state == JS_PROMISE_REJECTED ? JS_Throw(ctx, settled) : settled;
    }
    if (JS_IsException(result)) {
        JSValue exception = JS_GetException(ctx);
        const char *message = JS_ToCString(ctx, exception);
        (*env)->ThrowNew(env, error, message ? message : "QuickJS evaluation failed");
        JS_FreeCString(ctx, message);
        JS_FreeValue(ctx, exception);
    } else {
        size_t length;
        const char *bytes = JS_ToCStringLen(ctx, &length, result);
        if (bytes && length <= 8 * 1024 * 1024) {
            output = (*env)->NewByteArray(env, (jsize)length);
            if (output) (*env)->SetByteArrayRegion(env, output, 0, (jsize)length, (const jbyte *)bytes);
        } else {
            (*env)->ThrowNew(env, error, "source result too large");
        }
        JS_FreeCString(ctx, bytes);
    }
    JS_FreeValue(ctx, result);
cleanup:
    free(script);
    if (ctx) JS_FreeContext(ctx);
    JS_FreeRuntime(rt);
    return output;
}
