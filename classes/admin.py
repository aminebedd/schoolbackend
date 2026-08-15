from django.contrib import admin
from .models import Class, Schedule, CancelledSession


class ScheduleInline(admin.TabularInline):
    model = Schedule
    extra = 0


@admin.register(Class)
class ClassAdmin(admin.ModelAdmin):
    list_display = ['name', 'level', 'teacher', 'student_count', 'created_at']
    list_filter = ['level']
    search_fields = ['name', 'teacher__first_name', 'teacher__last_name']
    filter_horizontal = ['students']
    inlines = [ScheduleInline]


@admin.register(Schedule)
class ScheduleAdmin(admin.ModelAdmin):
    list_display = ['class_ref', 'day_of_week', 'start_time', 'end_time', 'room']
    list_filter = ['day_of_week']


@admin.register(CancelledSession)
class CancelledSessionAdmin(admin.ModelAdmin):
    list_display = ['schedule', 'date', 'cancelled_by', 'created_at']
    list_filter = ['date']
