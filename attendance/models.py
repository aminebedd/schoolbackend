from django.db import models
from django.conf import settings


class Attendance(models.Model):
    PRESENT = 'PRESENT'
    ABSENT = 'ABSENT'
    LATE = 'LATE'
    STATUS_CHOICES = [
        (PRESENT, 'Present'),
        (ABSENT, 'Absent'),
        (LATE, 'Late'),
    ]

    class_ref = models.ForeignKey(
        'classes.Class', on_delete=models.CASCADE, related_name='attendances'
    )
    date = models.DateField()
    student = models.ForeignKey(
        'people.Student', on_delete=models.CASCADE, related_name='attendances'
    )
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default=PRESENT)
    marked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='marked_attendances',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [('class_ref', 'date', 'student')]
        ordering = ['-date', 'student__last_name', 'student__first_name']

    def __str__(self):
        return f"{self.student} — {self.class_ref} — {self.date} — {self.status}"
