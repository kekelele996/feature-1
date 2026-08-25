from django.db import migrations, models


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
    ]
