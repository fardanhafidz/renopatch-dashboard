import mqtt, { MqttClient } from 'mqtt';
import { supabase } from './supabase';
import { calculateTakriScore, TelemetryData } from './takri';

// Default MQTT WebSocket Broker settings
export const DEFAULT_MQTT_BROKER = 'wss://broker.emqx.io:8084/mqtt';
export const DEFAULT_MQTT_TOPIC = 'renopatch/telemetry/#';

export interface MqttMessageEvent {
  topic: string;
  payload: any;
  timestamp: string;
}

class MqttService {
  private client: MqttClient | null = null;
  private isConnected = false;
  private brokerUrl = DEFAULT_MQTT_BROKER;
  private activeTopic = DEFAULT_MQTT_TOPIC;
  private listeners: Array<(event: MqttMessageEvent) => void> = [];
  private connectionListeners: Array<(connected: boolean, error?: string) => void> = [];

  constructor() {
    // Read cached broker settings if any
    if (typeof window !== 'undefined') {
      const savedBroker = localStorage.getItem('renopatch_mqtt_broker');
      if (savedBroker) this.brokerUrl = savedBroker;
    }
  }

  public getStatus() {
    return {
      connected: this.isConnected,
      brokerUrl: this.brokerUrl,
      topic: this.activeTopic,
    };
  }

  public connect(customBrokerUrl?: string) {
    if (customBrokerUrl) {
      this.brokerUrl = customBrokerUrl;
      if (typeof window !== 'undefined') {
        localStorage.setItem('renopatch_mqtt_broker', customBrokerUrl);
      }
    }

    if (this.client) {
      try {
        this.client.end(true);
      } catch (e) {
        console.warn('Closing previous MQTT client', e);
      }
    }

    console.log(`[MQTT] Connecting to ${this.brokerUrl}...`);

    try {
      this.client = mqtt.connect(this.brokerUrl, {
        clientId: `renopatch_nakes_${Math.random().toString(16).substring(2, 10)}`,
        clean: true,
        connectTimeout: 8000,
        reconnectPeriod: 3000,
      });

      this.client.on('connect', () => {
        console.log(`[MQTT] Connected successfully to ${this.brokerUrl}`);
        this.isConnected = true;
        this.notifyConnectionState(true);

        // Subscribe to default topic
        this.client?.subscribe(this.activeTopic, (err) => {
          if (err) {
            console.error('[MQTT] Subscription error:', err);
          } else {
            console.log(`[MQTT] Subscribed to ${this.activeTopic}`);
          }
        });
      });

      this.client.on('message', (topic, message) => {
        try {
          const raw = message.toString();
          const parsed = JSON.parse(raw);
          const timestamp = new Date().toISOString();

          console.log(`[MQTT Message on ${topic}]:`, parsed);

          // Notify internal listeners (UI logs)
          const msgEvent: MqttMessageEvent = { topic, payload: parsed, timestamp };
          this.listeners.forEach((fn) => fn(msgEvent));

          // Process and sync to Supabase
          this.handleIncomingTelemetry(parsed);
        } catch (e) {
          console.warn('[MQTT] Error parsing payload:', message.toString(), e);
        }
      });

      this.client.on('error', (err) => {
        console.error('[MQTT] Client error:', err.message);
        this.isConnected = false;
        this.notifyConnectionState(false, err.message);
      });

      this.client.on('offline', () => {
        this.isConnected = false;
        this.notifyConnectionState(false, 'Broker Offline');
      });

    } catch (err: any) {
      console.error('[MQTT] Failed to initiate connection:', err);
      this.isConnected = false;
      this.notifyConnectionState(false, err.message || 'Connection error');
    }
  }

  public disconnect() {
    if (this.client) {
      this.client.end();
      this.client = null;
    }
    this.isConnected = false;
    this.notifyConnectionState(false);
  }

  public subscribe(topic: string) {
    this.activeTopic = topic;
    if (this.client && this.isConnected) {
      this.client.subscribe(topic, (err) => {
        if (!err) console.log(`[MQTT] Subscribed to ${topic}`);
      });
    }
  }

  public publish(topic: string, messageObj: any) {
    if (this.client && this.isConnected) {
      const payloadStr = typeof messageObj === 'string' ? messageObj : JSON.stringify(messageObj);
      this.client.publish(topic, payloadStr, { qos: 0, retain: false }, (err) => {
        if (err) console.error('[MQTT] Publish error:', err);
        else console.log(`[MQTT Published to ${topic}]:`, messageObj);
      });
    } else {
      console.warn('[MQTT] Client not connected. Local event dispatch fallback.');
      // Local fallback for offline simulation
      this.handleIncomingTelemetry(messageObj);
    }
  }

  public onMessage(callback: (event: MqttMessageEvent) => void) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((fn) => fn !== callback);
    };
  }

  public onConnectionState(callback: (connected: boolean, error?: string) => void) {
    this.connectionListeners.push(callback);
    // Send current status immediately
    callback(this.isConnected);
    return () => {
      this.connectionListeners = this.connectionListeners.filter((fn) => fn !== callback);
    };
  }

  private notifyConnectionState(connected: boolean, error?: string) {
    this.connectionListeners.forEach((fn) => fn(connected, error));
  }

  /**
   * Data Pipeline: Process payload -> Compute TAKRI -> Insert Supabase telemetry_logs
   */
  private async handleIncomingTelemetry(payload: any) {
    if (!payload || typeof payload !== 'object') return;

    // Extract fields with fallbacks
    const patient_id = payload.patient_id || payload.device_id || 'p1-sim-id';
    const heart_rate = Number(payload.heart_rate || payload.bpm || 75);
    const spo2 = Number(payload.spo2 || 98);
    const skin_temp = Number(payload.skin_temp || payload.temp || 36.5);
    const env_temp = Number(payload.env_temp || 30.0);
    const env_humidity = Number(payload.env_humidity || 50);
    const gsr_value = Number(payload.gsr_value || payload.gsr || 60);
    const activity_level = payload.activity_level || 'Medium';
    const battery_level = Number(payload.battery_level || 90);

    const telemetryInput: TelemetryData = {
      heart_rate,
      spo2,
      skin_temp,
      env_temp,
      env_humidity,
      gsr_value,
      activity_level,
    };

    // Calculate TAKRI Score & Risk Category
    const { score, category } = calculateTakriScore(telemetryInput);

    const dbRecord = {
      patient_id,
      heart_rate,
      spo2,
      skin_temp,
      env_temp,
      env_humidity,
      gsr_value,
      activity_level,
      takri_score: score,
      risk_category: category,
      battery_level,
      recorded_at: new Date().toISOString(),
    };

    try {
      // 1. Insert telemetry log into Supabase
      await supabase.from('telemetry_logs').insert([dbRecord]);

      // 2. Mark patient as online
      await supabase.from('patients').update({ is_online: true }).eq('id', patient_id);
    } catch (e) {
      console.error('[MQTT Pipeline] Error saving telemetry log to Supabase:', e);
    }
  }
}

export const mqttService = new MqttService();
