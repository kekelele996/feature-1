"""Test settings: SQLite, no external services (Postgres/Redis/scheduler)."""
import os

os.environ.setdefault('DISABLE_SCHEDULER', '1')

from core.settings import *  # noqa

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': ':memory:',
    }
}

CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
    }
}
