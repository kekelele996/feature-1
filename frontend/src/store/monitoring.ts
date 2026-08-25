import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { MetricData, ProcessData, AlertData, ThresholdConfig, TimeRange, AlertFilter } from '../types';
import { metricsApi, processApi, alertApi } from '../api';

export const useMonitoringStore = defineStore('monitoring', () => {
  const latestMetric = ref<MetricData | null>(null);
  const metricHistory = ref<MetricData[]>([]);
  const topProcesses = ref<ProcessData[]>([]);
  const alerts = ref<AlertData[]>([]);
  const threshold = ref<ThresholdConfig>({ cpu: 80, memory: 80, disk: 80 });
  const timeRange = ref<TimeRange>('1h');
  const loading = ref(false);
  const error = ref<string | null>(null);
  const alertFilter = ref<AlertFilter>('all');
  const alertActionLoading = ref<number | 'all' | null>(null);
  const alertMessage = ref<{ type: 'success' | 'error'; text: string } | null>(null);

  const unacknowledgedCount = computed(() =>
    alerts.value.filter(a => !a.acknowledged).length
  );

  const setAlertMessage = (type: 'success' | 'error', text: string) => {
    alertMessage.value = { type, text };
    setTimeout(() => {
      alertMessage.value = null;
    }, 3000);
  };

  const fetchLatestMetric = async () => {
    try {
      const response = await metricsApi.getLatest();
      if (response.success) {
        latestMetric.value = response.data;
      }
    } catch (err) {
      error.value = '获取最新指标失败';
      console.error(err);
    }
  };

  const fetchMetricHistory = async () => {
    try {
      const response = await metricsApi.getHistory(timeRange.value);
      if (response.success) {
        metricHistory.value = response.data;
      }
    } catch (err) {
      error.value = '获取历史数据失败';
      console.error(err);
    }
  };

  const fetchTopProcesses = async () => {
    try {
      const response = await processApi.getTopProcesses();
      if (response.success) {
        topProcesses.value = response.data;
      }
    } catch (err) {
      error.value = '获取进程数据失败';
      console.error(err);
    }
  };

  const fetchAlerts = async () => {
    try {
      const response = await alertApi.getAlerts(alertFilter.value);
      if (response.success) {
        alerts.value = response.data;
      }
    } catch (err) {
      error.value = '获取告警数据失败';
      console.error(err);
    }
  };

  const fetchThreshold = async () => {
    try {
      const response = await alertApi.getThreshold();
      if (response.success) {
        threshold.value = response.data;
      }
    } catch (err) {
      error.value = '获取阈值配置失败';
      console.error(err);
    }
  };

  const updateThreshold = async (config: ThresholdConfig) => {
    try {
      loading.value = true;
      const response = await alertApi.updateThreshold(config);
      if (response.success) {
        threshold.value = response.data;
      }
    } catch (err) {
      error.value = '更新阈值配置失败';
      console.error(err);
    } finally {
      loading.value = false;
    }
  };

  const setAlertFilter = (filter: AlertFilter) => {
    alertFilter.value = filter;
    fetchAlerts();
  };

  const acknowledgeAlert = async (id: number) => {
    try {
      alertActionLoading.value = id;
      const response = await alertApi.acknowledge(id);
      if (response.success) {
        if (alertFilter.value === 'unacknowledged') {
          alerts.value = alerts.value.filter(a => a.id !== id);
        } else {
          const index = alerts.value.findIndex(a => a.id === id);
          if (index !== -1) {
            alerts.value[index] = response.data;
          }
        }
        setAlertMessage('success', response.message || '告警已确认');
      } else {
        setAlertMessage('error', response.message || '确认失败');
      }
    } catch (err) {
      setAlertMessage('error', '确认告警失败，请稍后重试');
      console.error(err);
    } finally {
      alertActionLoading.value = null;
    }
  };

  const acknowledgeAllAlerts = async () => {
    try {
      alertActionLoading.value = 'all';
      const response = await alertApi.acknowledgeAll();
      if (response.success) {
        const count = response.data.updated_count;
        if (alertFilter.value === 'unacknowledged') {
          alerts.value = [];
        } else {
          await fetchAlerts();
        }
        setAlertMessage('success', response.message || `已确认 ${count} 条告警`);
      } else {
        setAlertMessage('error', response.message || '批量确认失败');
      }
    } catch (err) {
      setAlertMessage('error', '批量确认失败，请稍后重试');
      console.error(err);
    } finally {
      alertActionLoading.value = null;
    }
  };

  const setTimeRange = (range: TimeRange) => {
    timeRange.value = range;
    fetchMetricHistory();
  };

  const fetchAll = async () => {
    loading.value = true;
    await Promise.all([
      fetchLatestMetric(),
      fetchMetricHistory(),
      fetchTopProcesses(),
      fetchAlerts(),
      fetchThreshold(),
    ]);
    loading.value = false;
  };

  return {
    latestMetric,
    metricHistory,
    topProcesses,
    alerts,
    threshold,
    timeRange,
    loading,
    error,
    alertFilter,
    alertActionLoading,
    alertMessage,
    unacknowledgedCount,
    fetchLatestMetric,
    fetchMetricHistory,
    fetchTopProcesses,
    fetchAlerts,
    fetchThreshold,
    updateThreshold,
    setTimeRange,
    setAlertFilter,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    fetchAll,
  };
});
