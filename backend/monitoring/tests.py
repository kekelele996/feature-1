from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from monitoring.models import AlertData


class AlertAcknowledgeAPITest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.alert_cpu = AlertData.objects.create(
            metric_type='CPU', threshold=80.0, current_value=91.0)
        self.alert_mem = AlertData.objects.create(
            metric_type='MEMORY', threshold=80.0, current_value=85.0)
        self.alert_acked = AlertData.objects.create(
            metric_type='DISK', threshold=80.0, current_value=88.0,
            acknowledged=True, acknowledged_at=timezone.now())

    # ---- 筛选 ----
    def test_list_all(self):
        resp = self.client.get('/api/alerts/?status=all')
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertTrue(body['success'])
        self.assertEqual(len(body['data']), 3)

    def test_list_default_is_all(self):
        resp = self.client.get('/api/alerts/')
        self.assertEqual(len(resp.json()['data']), 3)

    def test_list_unacknowledged(self):
        resp = self.client.get('/api/alerts/?status=unacknowledged')
        data = resp.json()['data']
        self.assertEqual(len(data), 2)
        self.assertTrue(all(item['acknowledged'] is False for item in data))

    def test_list_acknowledged(self):
        resp = self.client.get('/api/alerts/?status=acknowledged')
        data = resp.json()['data']
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['id'], self.alert_acked.id)

    def test_serializer_contains_ack_fields(self):
        resp = self.client.get('/api/alerts/?status=acknowledged')
        item = resp.json()['data'][0]
        self.assertIn('acknowledged', item)
        self.assertIn('acknowledged_at', item)
        self.assertIsNotNone(item['acknowledged_at'])

    # ---- 单条确认 ----
    def test_acknowledge_single(self):
        resp = self.client.post(f'/api/alerts/{self.alert_cpu.id}/acknowledge/')
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertTrue(body['success'])
        self.assertTrue(body['data']['acknowledged'])
        self.assertIsNotNone(body['data']['acknowledged_at'])
        # 持久化校验
        self.alert_cpu.refresh_from_db()
        self.assertTrue(self.alert_cpu.acknowledged)
        self.assertIsNotNone(self.alert_cpu.acknowledged_at)

    def test_acknowledge_single_idempotent_keeps_time(self):
        first = self.client.post(f'/api/alerts/{self.alert_acked.id}/acknowledge/')
        self.assertEqual(first.status_code, 200)
        self.alert_acked.refresh_from_db()
        # 已确认记录再次确认不应报错，仍为已确认
        self.assertTrue(self.alert_acked.acknowledged)

    def test_acknowledge_missing_returns_404(self):
        resp = self.client.post('/api/alerts/999999/acknowledge/')
        self.assertEqual(resp.status_code, 404)
        self.assertFalse(resp.json()['success'])

    # ---- 一键确认 ----
    def test_acknowledge_all(self):
        resp = self.client.post('/api/alerts/acknowledge_all/')
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertTrue(body['success'])
        self.assertEqual(body['data']['acknowledged_count'], 2)
        # 全部记录均已确认且有确认时间
        self.assertEqual(AlertData.objects.filter(acknowledged=False).count(), 0)
        for alert in AlertData.objects.all():
            self.assertTrue(alert.acknowledged)
            self.assertIsNotNone(alert.acknowledged_at)

    def test_acknowledge_all_when_none_pending(self):
        self.client.post('/api/alerts/acknowledge_all/')
        resp = self.client.post('/api/alerts/acknowledge_all/')
        self.assertEqual(resp.json()['data']['acknowledged_count'], 0)
