from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    ClassViewSet, ClassScheduleView, ScheduleDetailView,
    MyScheduleView, ScheduleCancelView,
    TimetableView, TimetableDetailView,
)

router = DefaultRouter()
router.register(r'classes', ClassViewSet, basename='class')

urlpatterns = [
    path('', include(router.urls)),
    path('classes/<int:class_id>/schedule/', ClassScheduleView.as_view(), name='class-schedule'),
    path('schedule/<int:pk>/', ScheduleDetailView.as_view(), name='schedule-detail'),
    path('students/my-schedule/', MyScheduleView.as_view(), name='student-my-schedule'),
    path('schedule/<int:pk>/cancel/', ScheduleCancelView.as_view(), name='schedule-cancel'),
    path('timetable/', TimetableView.as_view(), name='timetable'),
    path('timetable/<int:pk>/', TimetableDetailView.as_view(), name='timetable-detail'),
]
