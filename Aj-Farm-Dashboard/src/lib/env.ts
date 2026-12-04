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
  channelSet(id: number) { return `${env.topicBase}/ch/${id}/set`; },
  channelConfig(id: number) { return `${env.topicBase}/ch/${id}/config`; },
  get wifiScan() { return `${env.topicBase}/wifi/scan`; },
  get wifiConnect() { return `${env.topicBase}/wifi/connect`; },
  get wifiForget() { return `${env.topicBase}/wifi/forget`; },
  get wifiNetworks() { return `${env.topicBase}/wifi/networks`; },
  get wifiResult() { return `${env.topicBase}/wifi/result`; },
  get restart() { return `${env.topicBase}/restart`; },
  get automation() { return `${env.topicBase}/auto/config`; },
};
