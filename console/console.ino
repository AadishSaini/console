#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>

#include "secrets.h"




// Relay pins
const int relays[] = {D1, D2, D5, D6};
const int relayCount = 4;

// Your working relay test used active LOW
const int RELAY_ON = LOW;
const int RELAY_OFF = HIGH;

const unsigned long POLL_INTERVAL = 1500;
const unsigned long TOKEN_REFRESH_INTERVAL = 50UL * 60UL * 1000UL;

String idToken;
String refreshToken;

unsigned long lastPoll = 0;
unsigned long tokenIssuedAt = 0;

WiFiClientSecure secureClient;

// ================= AUTHENTICATION =================

bool signInAnonymously() {
    HTTPClient http;

    String url =
      "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key="
      + String(API_KEY);

    secureClient.setInsecure(); // Prototype only; configure certificate validation for production.

    if (!http.begin(secureClient, url)) return false;

    http.addHeader("Content-Type", "application/json");

    int response = http.POST(
      "{\"returnSecureToken\":true}"
    );

    if (response != 200) {
        Serial.println("Authentication failed:");
        Serial.println(http.getString());
        http.end();
        return false;
    }

    JsonDocument doc;
    DeserializationError error =
      deserializeJson(doc, http.getString());

    if (error) {
        http.end();
        return false;
    }

    idToken = doc["idToken"].as<String>();
    refreshToken = doc["refreshToken"].as<String>();

    tokenIssuedAt = millis();

    http.end();

    Serial.println("Firebase authentication successful!");
    return true;
}

// ================= TOKEN REFRESH =================

bool refreshFirebaseToken() {
    HTTPClient http;

    String url =
      "https://securetoken.googleapis.com/v1/token?key="
      + String(API_KEY);

    if (!http.begin(secureClient, url)) return false;

    http.addHeader(
      "Content-Type",
      "application/x-www-form-urlencoded"
    );

    String body =
      "grant_type=refresh_token&refresh_token=" + refreshToken;

    int response = http.POST(body);

    if (response != 200) {
        Serial.println("Token refresh failed:");
        Serial.println(http.getString());
        http.end();
        return false;
    }

    JsonDocument doc;
    DeserializationError error =
      deserializeJson(doc, http.getString());

    if (error) {
        http.end();
        return false;
    }

    idToken = doc["id_token"].as<String>();
    refreshToken = doc["refresh_token"].as<String>();

    tokenIssuedAt = millis();

    http.end();

    Serial.println("Firebase token refreshed!");
    return true;
}

// ================= RELAY CONTROL =================

void setRelay(int index, bool state) {
    digitalWrite(
      relays[index],
      state ? RELAY_ON : RELAY_OFF
    );
}

// ================= FIREBASE POLLING =================

void pollFirebase() {
    if (idToken.length() == 0) return;

    HTTPClient http;

    String url =
      String(DATABASE_URL) +
      "/room/devices.json?auth=" + idToken;

    if (!http.begin(secureClient, url)) return;

    int response = http.GET();

    if (response == 401) {
        Serial.println("Firebase token rejected. Refreshing...");
        http.end();
        refreshFirebaseToken();
        return;
    }

    if (response != 200) {
        Serial.print("Database HTTP error: ");
        Serial.println(response);
        http.end();
        return;
    }

    String payload = http.getString();
    http.end();

    JsonDocument doc;

    DeserializationError error =
      deserializeJson(doc, payload);

    if (error || !doc.is<JsonObject>()) {
        Serial.println("Invalid Firebase data");
        return;
    }

    bool states[] = {
      doc["relay1"] | false,
      doc["relay2"] | false,
      doc["relay3"] | false,
      doc["relay4"] | false
    };

    for (int i = 0; i < relayCount; i++) {
        setRelay(i, states[i]);
    }

    Serial.print("Relay states: ");

    for (int i = 0; i < relayCount; i++) {
        Serial.print(states[i] ? "ON " : "OFF ");
    }

    Serial.println();
}

// ================= SETUP =================

void setup() {
    Serial.begin(115200);

    // Keep relays OFF during startup
    for (int i = 0; i < relayCount; i++) {
        digitalWrite(relays[i], RELAY_OFF);
        pinMode(relays[i], OUTPUT);
    }

    Serial.println("\nRoom automation starting...");

    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    Serial.print("Connecting to WiFi");

    while (WiFi.status() != WL_CONNECTED) {
        delay(500);
        Serial.print(".");
    }

    Serial.println("\nWiFi connected!");
    Serial.println(WiFi.localIP());

    while (!signInAnonymously()) {
        Serial.println("Retrying authentication...");
        delay(5000);
    }

    // Read initial database states
    pollFirebase();
    lastPoll = millis();
}

// ================= MAIN LOOP =================

void loop() {

    if (WiFi.status() != WL_CONNECTED) {
        WiFi.reconnect();
        delay(1000);
        return;
    }

    if (millis() - tokenIssuedAt >= TOKEN_REFRESH_INTERVAL) {
        refreshFirebaseToken();
    }

    if (millis() - lastPoll >= POLL_INTERVAL) {
        lastPoll = millis();
        pollFirebase();
    }
}