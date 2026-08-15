import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate
from django.core.mail import send_mail
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError

from .models import PasswordResetOTP, User, UserRole
from .serializers import (
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    UserSerializer,
)

logger = logging.getLogger('accounts')

OTP_VALIDITY_MINUTES = 10


class LoginRateThrottle(AnonRateThrottle):
    scope = 'login'


class PasswordResetRateThrottle(AnonRateThrottle):
    scope = 'password_reset'


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = authenticate(
            request,
            username=serializer.validated_data['email'],
            password=serializer.validated_data['password'],
        )
        if not user:
            logger.warning('Failed login attempt for email=%s ip=%s',
                           serializer.validated_data.get('email'), request.META.get('REMOTE_ADDR'))
            return Response(
                {'detail': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        if not user.is_active:
            return Response(
                {'detail': 'هذا الحساب معطل.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        logger.info('User logged in: id=%s email=%s role=%s', user.id, user.email, user.role)
        refresh = RefreshToken.for_user(user)
        return Response({
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': UserSerializer(user).data,
        })


class RefreshView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if not refresh_token:
            return Response({'detail': 'رمز التحديث مطلوب.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            token = RefreshToken(refresh_token)
            return Response({'access': str(token.access_token)})
        except TokenError:
            return Response({'detail': 'رمز غير صالح أو منتهي الصلاحية.'}, status=status.HTTP_401_UNAUTHORIZED)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if not refresh_token:
            return Response({'detail': 'رمز التحديث مطلوب.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
            logger.info('User logged out: id=%s', request.user.id)
            return Response({'detail': 'تم تسجيل الخروج بنجاح.'}, status=status.HTTP_200_OK)
        except TokenError:
            return Response({'detail': 'رمز غير صالح أو منتهي الصلاحية.'}, status=status.HTTP_400_BAD_REQUEST)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class PasswordResetRequestView(APIView):
    """Send a one-time password to a student/teacher's email to reset their password."""
    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetRateThrottle]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email']

        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user and user.role in (UserRole.STUDENT, UserRole.TEACHER):
            code = f'{secrets.randbelow(1000000):06d}'
            PasswordResetOTP.objects.create(
                user=user,
                code=code,
                expires_at=timezone.now() + timedelta(minutes=OTP_VALIDITY_MINUTES),
            )
            try:
                send_mail(
                    subject='رمز إعادة تعيين كلمة المرور - ExcellenceSchool',
                    message=(
                        f'رمزك المؤقت لمرة واحدة هو: {code}.\n'
                        f'ينتهي هذا الرمز بعد {OTP_VALIDITY_MINUTES} دقائق. '
                        'إذا لم تطلب هذا الرمز، يمكنك تجاهل هذه الرسالة.'
                    ),
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[user.email],
                    fail_silently=False,
                )
                logger.info('Password reset OTP sent: user_id=%s', user.id)
            except Exception:
                logger.exception('Failed to send password reset OTP email: user_id=%s', user.id)
        else:
            logger.info('Password reset OTP requested for unknown/ineligible email=%s', email)

        # Always return the same response so emails can't be enumerated.
        return Response({'detail': 'إذا كان هناك حساب مرتبط بهذا البريد الإلكتروني، فقد تم إرسال رمز التحقق إليه.'})


class PasswordResetConfirmView(APIView):
    """Verify an OTP and set a new password for a student/teacher account."""
    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetRateThrottle]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email']
        otp = serializer.validated_data['otp']
        new_password = serializer.validated_data['new_password']

        user = User.objects.filter(
            email__iexact=email, is_active=True, role__in=(UserRole.STUDENT, UserRole.TEACHER),
        ).first()

        otp_obj = None
        if user:
            otp_obj = PasswordResetOTP.objects.filter(user=user, code=otp, is_used=False).order_by('-created_at').first()

        if not user or not otp_obj or not otp_obj.is_valid():
            return Response({'detail': 'رمز التحقق غير صالح أو منتهي الصلاحية.'}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)
        user.save(update_fields=['password'])

        PasswordResetOTP.objects.filter(user=user, is_used=False).update(is_used=True)

        logger.info('Password reset via OTP: user_id=%s', user.id)
        return Response({'detail': 'تم إعادة تعيين كلمة المرور بنجاح.'})
