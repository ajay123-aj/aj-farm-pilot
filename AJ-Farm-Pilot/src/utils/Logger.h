#pragma once
#include <Arduino.h>

#define LOG(tag, fmt, ...) Serial.printf("[%8lu][%s] " fmt "\n", millis(), tag, ##__VA_ARGS__)
