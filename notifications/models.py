from django.db import models
from django.conf import settings


class Notification(models.Model):
    PLAN_EXPIRED      = 'PLAN_EXPIRED'
    SESSION_CANCELLED = 'SESSION_CANCELLED'
    PLAN_RENEWED      = 'PLAN_RENEWED'
    PLAN_DEBT         = 'PLAN_DEBT'
    GENERAL           = 'GENERAL'

    TYPE_CHOICES = [
        (PLAN_EXPIRED,      'انتهاء الاشتراك'),
        (SESSION_CANCELLED, 'إلغاء الحصة'),
        (PLAN_RENEWED,      'تجديد الاشتراك'),
        (PLAN_DEBT,         'تجاوز الاشتراك'),
        (GENERAL,           'عام'),
    ]

    recipient  = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications',
    )
    type       = models.CharField(max_length=20, choices=TYPE_CHOICES, default=GENERAL)
    title      = models.CharField(max_length=200)
    message    = models.TextField()
    is_read    = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'[{self.type}] {self.title} → {self.recipient}'
