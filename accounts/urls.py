from django.urls import path
from .views import (
    LoginView,
    LogoutView,
    MeView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    RefreshView,
)

urlpatterns = [
    path('login/', LoginView.as_view(), name='auth-login'),
    path('refresh/', RefreshView.as_view(), name='auth-refresh'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('me/', MeView.as_view(), name='auth-me'),
    path('password/otp/request/', PasswordResetRequestView.as_view(), name='auth-password-otp-request'),
    path('password/otp/confirm/', PasswordResetConfirmView.as_view(), name='auth-password-otp-confirm'),
]
