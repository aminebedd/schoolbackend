from django.urls import path
from .views import (
    MarkAttendanceView,
    AttendanceListView,
    MyAttendanceView,
    AttendanceStatsView,
    UnmarkedTodayView,
)

urlpatterns = [
    path('attendance/mark/', MarkAttendanceView.as_view()),
    path('attendance/', AttendanceListView.as_view()),
    path('attendance/my-attendance/', MyAttendanceView.as_view()),
    path('attendance/stats/', AttendanceStatsView.as_view()),
    path('attendance/unmarked-today/', UnmarkedTodayView.as_view()),
]
