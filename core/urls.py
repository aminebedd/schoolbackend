from django.urls import path
from .views import (
    SpecialityListCreateView, SpecialityDetailView,
    AcademicLevelListCreateView, AcademicLevelDetailView,
)

urlpatterns = [
    path('specialities/', SpecialityListCreateView.as_view(), name='speciality-list'),
    path('specialities/<int:pk>/', SpecialityDetailView.as_view(), name='speciality-detail'),
    path('levels/', AcademicLevelListCreateView.as_view(), name='level-list'),
    path('levels/<int:pk>/', AcademicLevelDetailView.as_view(), name='level-detail'),
]
