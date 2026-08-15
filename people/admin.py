from django.contrib import admin
from .models import Teacher, Student, Plan, StudentPlan


@admin.register(Teacher)
class TeacherAdmin(admin.ModelAdmin):
    list_display = ['full_name', 'speciality', 'phone', 'created_at']
    search_fields = ['first_name', 'last_name', 'speciality', 'user__email']


@admin.register(Student)
class StudentAdmin(admin.ModelAdmin):
    list_display = ['full_name', 'level', 'parent_phone', 'is_active', 'created_at']
    list_filter = ['level', 'is_active']
    search_fields = ['first_name', 'last_name', 'user__email', 'parent_phone']


@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    list_display = ['name', 'sessions', 'price', 'created_at']


@admin.register(StudentPlan)
class StudentPlanAdmin(admin.ModelAdmin):
    list_display = ['student', 'plan', 'start_date', 'remaining_sessions', 'status', 'created_at']
    list_filter = ['status']
