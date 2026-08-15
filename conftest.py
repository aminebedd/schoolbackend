import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

User = get_user_model()


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def admin_user(db):
    return User.objects.create_user(
        email='admin@test.com', password='AdminPass123!',
        first_name='Admin', last_name='User', role='ADMIN', is_staff=True,
    )


@pytest.fixture
def teacher_user(db):
    return User.objects.create_user(
        email='teacher@test.com', password='TeacherPass123!',
        first_name='Jane', last_name='Teacher', role='TEACHER',
    )


@pytest.fixture
def student_user(db):
    return User.objects.create_user(
        email='student@test.com', password='StudentPass123!',
        first_name='John', last_name='Student', role='STUDENT',
    )


@pytest.fixture
def admin_client(api_client, admin_user):
    api_client.force_authenticate(user=admin_user)
    return api_client


@pytest.fixture
def teacher_client(api_client, teacher_user):
    api_client.force_authenticate(user=teacher_user)
    return api_client


@pytest.fixture
def student_client(api_client, student_user):
    api_client.force_authenticate(user=student_user)
    return api_client
