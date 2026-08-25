import { defineStore } from 'pinia';
import { ref } from 'vue';
import axios from 'axios';
import type {
  MetricData,
  ProcessData,
  AlertData,
  AlertFilter,
  AlertCounts,
  ActionNotice,
  ThresholdConfig,
  TimeRange,
} from '../types';
import { metricsApi, processApi, alertApi } from '../api';

const getErrorMessage = (err: unknown, fallback: string): string => {
  if (axios.isAxiosError(err)) {
    const serverMessage = err.response?.data?.message;
    if (typeof serverMessage === 'string' && serverMessage) {
      return serverMessage;
    }
    if (err.code === 'ECONNABORTED') {
      return '请求超时，请稍后重试';
    }
    if (err.response) {
      return `${fallback}（HTTP ${err.response.status}）`;
    }
    return '网络连接失败，请检查网络后重试';
  }
  return fallback;
};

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
  const alertCounts = ref<AlertCounts>({ total: 0, unacknowledged: 0, acknowledged: 0 });
  const alertActionLoading = ref(false);
  const acknowledgingId = ref<number | null>(null);
  const notice = ref<ActionNotice | null>(null);
  let noticeTimer: number | null = null;

  const showNotice = (type: ActionNotice['type'], text: string) => {
    notice.value = { type, text };
    if (noticeTimer !== null) {
      window.clearTimeout(noticeTimer);
    }
    noticeTimer = window.setTimeout(() => {
      notice.value = null;
      noticeTimer = null;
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
        alertCounts.value = response.counts;
      } else {
        showNotice('error', response.message || '获取告警数据失败');
      }
    } catch (err) {
      error.value = '获取告警数据失败';
      showNotice('error', getErrorMessage(err, '获取告警数据失败，请稍后重试'));
      console.error(err);
    }
  };

  const setAlertFilter = (filter: AlertFilter) => {
    if (alertFilter.value === filter) return;
    alertFilter.value = filter;
    fetchAlerts();
  };

  const acknowledgeAlert = async (id: number) => {
    if (acknowledgingId.value !== null) return;
    acknowledgingId.value = id;
    try {
      const response = await alertApi.acknowledgeAlert(id);
      if (response.success) {
        showNotice('success', response.message || '告警确认成功');
        await fetchAlerts();
      } else {
        showNotice('error', response.message || '告警确认失败');
      }
    } catch (err) {
      showNotice('error', getErrorMessage(err, '告警确认失败，请稍后重试'));
      console.error(err);
    } finally {
      acknowledgingId.value = null;
    }
  };

  const acknowledgeAllAlerts = async () => {
    if (alertActionLoading.value || alertCounts.value.unacknowledged === 0) return;
    alertActionLoading.value = true;
    try {
      const response = await alertApi.acknowledgeAllAlerts();
      if (response.success) {
        showNotice('success', response.message || '已确认全部未确认告警');
        await fetchAlerts();
      } else {
        showNotice('error', response.message || '一键确认失败');
      }
    } catch (err) {
      showNotice('error', getErrorMessage(err, '一键确认失败，请稍后重试'));
      console.error(err);
    } finally {
      alertActionLoading.value = false;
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
    alertCounts,
    alertActionLoading,
    acknowledgingId,
    notice,
    fetchLatestMetric,
    fetchMetricHistory,
    fetchTopProcesses,
    fetchAlerts,
    setAlertFilter,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    fetchThreshold,
    updateThreshold,
    setTimeRange,
    fetchAll,
  };
});
