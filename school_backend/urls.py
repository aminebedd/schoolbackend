from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/auth/', include('accounts.urls')),
    path('api/', include('classes.urls')),
    path('api/', include('people.urls')),
    path('api/', include('attendance.urls')),
    path('api/', include('notifications.urls')),
    path('api/settings/', include('core.urls')),
]
