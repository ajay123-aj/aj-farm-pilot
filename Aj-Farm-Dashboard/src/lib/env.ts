import "server-only";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. Copy .env.example to .env.local and fill it in.`);
  return v;
}

export const env = {
  get adminUser() { return required("ADMIN_USERNAME"); },
  get adminPassword() { return required("ADMIN_PASSWORD"); },
  get sessionSecret() {
    const s = required("SESSION_SECRET");
    if (s.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters.");
    return s;
  },
  get sessionHours() { return Number(process.env.SESSION_HOURS ?? 8); },

  get mqttUrl() { return required("MQTT_URL"); },
  get mqttUsername() { return process.env.MQTT_USERNAME || undefined; },
  get mqttPassword() { return process.env.MQTT_PASSWORD || undefined; },
  get topicBase() { return process.env.MQTT_TOPIC_BASE || "aj-farm-pilot"; },
};

export const topics = {
  get status() { return `${env.topicBase}/status`; },
  get info() { return `${env.topicBase}/info`; },
  get ledSet() { return `${env.topicBase}/led/set`; },
  get ledState() { return `${env.topicBase}/led/state`; },
};
