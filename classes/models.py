from django.db import models
from django.utils import timezone
from accounts.models import User
from people.models import Teacher, Student


DAY_CHOICES = [
    (0, 'Monday'), (1, 'Tuesday'), (2, 'Wednesday'),
    (3, 'Thursday'), (4, 'Friday'), (5, 'Saturday'), (6, 'Sunday'),
]

DAY_NAMES = {v: k for k, v in DAY_CHOICES}

# Subject → color mapping (used by frontend)
SUBJECT_COLORS = [
    '#6366f1', '#10b981', '#f59e0b', '#06b6d4',
    '#ec4899', '#8b5cf6', '#14b8a6', '#f97316',
]


class Class(models.Model):
    name       = models.CharField(max_length=150)
    level      = models.CharField(max_length=150)
    speciality = models.ForeignKey('core.Speciality', on_delete=models.SET_NULL, null=True, blank=True, related_name='classes')
    teacher    = models.ForeignKey(Teacher, on_delete=models.SET_NULL, null=True, related_name='classes')
    students   = models.ManyToManyField(Student, blank=True, related_name='enrolled_classes')
    color      = models.CharField(max_length=7, default='#6366f1')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = 'classes'
        ordering = ['name']

    def __str__(self):
        return f'{self.name} ({self.level})'

    @property
    def student_count(self):
        return self.students.count()


class Schedule(models.Model):
    class_ref  = models.ForeignKey(Class, on_delete=models.CASCADE, related_name='schedules')
    day_of_week = models.IntegerField(choices=DAY_CHOICES)
    start_time = models.TimeField()
    end_time   = models.TimeField()
    room       = models.CharField(max_length=50, blank=True)

    class Meta:
        ordering = ['day_of_week', 'start_time']

    def __str__(self):
        day = dict(DAY_CHOICES).get(self.day_of_week, '?')
        return f'{self.class_ref.name} — {day} {self.start_time:%H:%M}–{self.end_time:%H:%M}'

    def clean(self):
        from django.core.exceptions import ValidationError
        if self.start_time and self.end_time and self.start_time >= self.end_time:
            raise ValidationError('يجب أن يكون وقت البدء قبل وقت الانتهاء.')


class CancelledSession(models.Model):
    schedule     = models.ForeignKey(Schedule, on_delete=models.CASCADE, related_name='cancellations')
    date         = models.DateField()
    reason       = models.TextField(blank=True)
    cancelled_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='cancellations')
    created_at   = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [('schedule', 'date')]
        ordering = ['-date']

    def __str__(self):
        return f'Cancelled: {self.schedule} on {self.date}'
