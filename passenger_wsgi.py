import sys
import os

# Add project root to Python path
PROJECT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, PROJECT_DIR)

os.environ['DJANGO_SETTINGS_MODULE'] = 'school_backend.settings.production'

from django.core.wsgi import get_wsgi_application
application = get_wsgi_application()
