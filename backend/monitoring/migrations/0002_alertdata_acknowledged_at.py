from django.db import migrations, models


def backfill_acknowledged_at(apps, schema_editor):
    AlertData = apps.get_model('monitoring', 'AlertData')
    # 历史已确认但无确认时间的告警，回填为触发时间
    AlertData.objects.filter(acknowledged=True, acknowledged_at__isnull=True).update(
        acknowledged_at=models.F('triggered_at')
    )


class Migration(migrations.Migration):

    dependencies = [
        ('monitoring', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='alertdata',
            name='acknowledged_at',
            field=models.DateTimeField(blank=True, help_text='确认时间', null=True),
        ),
        migrations.RunPython(backfill_acknowledged_at, migrations.RunPython.noop),
    ]
