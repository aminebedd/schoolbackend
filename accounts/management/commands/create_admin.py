"""
Management command to create default admin accounts.

Usage:
    python manage.py create_admin
    python manage.py create_admin --email admin@myschool.dz --password MyPass123
    python manage.py create_admin --finance-only
"""
from django.core.management.base import BaseCommand
from django.db import IntegrityError
from accounts.models import User, UserRole


class Command(BaseCommand):
    help = 'Create default admin (and optional finance) accounts'

    def add_arguments(self, parser):
        parser.add_argument('--email',    default='admin@excellence.dz')
        parser.add_argument('--password', default='Admin@2026')
        parser.add_argument('--first-name', default='Admin', dest='first_name')
        parser.add_argument('--last-name',  default='',      dest='last_name')
        parser.add_argument(
            '--finance-only', action='store_true',
            help='Only create the finance super-admin account'
        )
        parser.add_argument(
            '--no-finance', action='store_true',
            help='Skip creating the finance account'
        )

    def handle(self, *args, **options):
        if not options['finance_only']:
            self._create(
                email=options['email'],
                password=options['password'],
                first_name=options['first_name'],
                last_name=options['last_name'],
                is_super_admin=False,
                label='Admin',
            )

        if not options['no_finance']:
            self._create(
                email='finance@excellence.dz',
                password='Finance@2026',
                first_name='Finance',
                last_name='',
                is_super_admin=True,
                label='Finance (super-admin)',
            )

    def _create(self, email, password, first_name, last_name, is_super_admin, label):
        if User.objects.filter(email=email).exists():
            self.stdout.write(self.style.WARNING(
                f'⚠  {label} account already exists: {email} — skipped'
            ))
            return
        try:
            user = User.objects.create_user(
                email=email,
                password=password,
                first_name=first_name,
                last_name=last_name,
                role=UserRole.ADMIN,
                is_staff=True,
                is_superuser=True,
                is_super_admin=is_super_admin,
            )
            self.stdout.write(self.style.SUCCESS(
                f'✓  {label} created → {user.email}  |  password: {password}'
            ))
        except IntegrityError as e:
            self.stdout.write(self.style.ERROR(f'✗  Failed to create {label}: {e}'))
