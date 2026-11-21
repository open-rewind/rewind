# Copyright 2026 Sanjeever
# SPDX-License-Identifier: GPL-3.0-only
cmake_minimum_required(VERSION 3.22)
project(appmodules)
include(${REACT_ANDROID_DIR}/cmake-utils/ReactNative-application.cmake)

include(FetchContent)
FetchContent_Declare(quickjs
    URL https://bellard.org/quickjs/quickjs-2026-06-04.tar.xz
    URL_HASH SHA256=b376e839b322978313d929fd20663b11ba58b75df5a46c126dd19ea2fa70ad2a)
FetchContent_MakeAvailable(quickjs)
add_library(rewind_source SHARED source_runtime.c
    ${quickjs_SOURCE_DIR}/quickjs.c ${quickjs_SOURCE_DIR}/libregexp.c
    ${quickjs_SOURCE_DIR}/libunicode.c ${quickjs_SOURCE_DIR}/cutils.c ${quickjs_SOURCE_DIR}/dtoa.c)
target_include_directories(rewind_source PRIVATE ${quickjs_SOURCE_DIR})
target_compile_definitions(rewind_source PRIVATE _GNU_SOURCE CONFIG_VERSION="2026-06-04")
target_compile_options(rewind_source PRIVATE -fvisibility=hidden)
target_link_options(rewind_source PRIVATE "-Wl,-z,max-page-size=16384")
target_link_libraries(rewind_source m)
