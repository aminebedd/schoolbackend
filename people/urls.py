from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    TeacherViewSet, StudentViewSet, PlanViewSet, DashboardStatsView, MyStudentProfileView,
    FinanceStatsView, InvoiceViewSet,
)

router = DefaultRouter()
router.register(r'teachers', TeacherViewSet, basename='teacher')
router.register(r'students', StudentViewSet, basename='student')
router.register(r'plans', PlanViewSet, basename='plan')
router.register(r'invoices', InvoiceViewSet, basename='invoice')

urlpatterns = [
    # Must come before the router include — otherwise the student detail route
    # (students/<pk>/) greedily matches "my-profile" as a pk.
    path('students/my-profile/', MyStudentProfileView.as_view(), name='my-student-profile'),
    path('dashboard/stats/', DashboardStatsView.as_view(), name='dashboard-stats'),
    path('admin/finance/stats/', FinanceStatsView.as_view(), name='finance-stats'),
    path('', include(router.urls)),
]
