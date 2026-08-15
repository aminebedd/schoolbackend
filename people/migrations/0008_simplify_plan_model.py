"""
Migration 0008: Remove MONTHLY plan concept completely.

Changes:
- Plan: add sessions, remove type/value/speciality FK/level
- StudentPlan: remove end_date/plan_type/plan_label, make plan non-nullable,
  convert MONTHLY plans to sessions-based, drop orphaned rows.
"""
import django.db.models.deletion
from django.db import migrations, models


def convert_to_sessions(apps, schema_editor):
    """Populate Plan.sessions from value; fix orphaned StudentPlan rows."""
    Plan = apps.get_model('people', 'Plan')
    StudentPlan = apps.get_model('people', 'StudentPlan')

    # Copy Plan.value -> Plan.sessions (value exists until later RemoveField ops)
    for plan in Plan.objects.all():
        plan.sessions = plan.value if plan.value else 20
        plan.save(update_fields=['sessions'])

    # Remove StudentPlans without a plan FK (legacy direct-entry rows)
    StudentPlan.objects.filter(plan__isnull=True).delete()

    # Ensure remaining/total sessions are set for any rows that lack them
    for sp in StudentPlan.objects.filter(remaining_sessions__isnull=True).select_related('plan'):
        if sp.plan:
            sp.remaining_sessions = sp.plan.sessions
            sp.total_sessions = sp.plan.sessions
            sp.save(update_fields=['remaining_sessions', 'total_sessions'])

    for sp in StudentPlan.objects.filter(total_sessions__isnull=True).select_related('plan'):
        if sp.plan:
            sp.total_sessions = sp.plan.sessions
            sp.save(update_fields=['total_sessions'])


class Migration(migrations.Migration):

    dependencies = [
        ('people', '0007_plan_level_plan_speciality_and_more'),
        ('core', '0001_initial'),
    ]

    operations = [
        # ── Step 1: Add Plan.sessions (nullable while we populate it) ───────
        migrations.AddField(
            model_name='plan',
            name='sessions',
            field=models.IntegerField(null=True, blank=True, help_text='Number of sessions in this plan'),
        ),

        # ── Step 2: Data migration ───────────────────────────────────────────
        migrations.RunPython(convert_to_sessions, migrations.RunPython.noop),

        # ── Step 3: Make sessions non-nullable ───────────────────────────────
        migrations.AlterField(
            model_name='plan',
            name='sessions',
            field=models.IntegerField(help_text='Number of sessions in this plan'),
        ),

        # ── Step 4: Remove old Plan fields ───────────────────────────────────
        migrations.RemoveField(model_name='plan', name='type'),
        migrations.RemoveField(model_name='plan', name='value'),
        migrations.RemoveField(model_name='plan', name='level'),
        migrations.RemoveField(model_name='plan', name='speciality'),

        # ── Step 5: Remove old StudentPlan fields ────────────────────────────
        migrations.RemoveField(model_name='studentplan', name='end_date'),
        migrations.RemoveField(model_name='studentplan', name='plan_type'),
        migrations.RemoveField(model_name='studentplan', name='plan_label'),

        # ── Step 6: Make StudentPlan.plan non-nullable (use PROTECT) ─────────
        migrations.AlterField(
            model_name='studentplan',
            name='plan',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name='student_plans',
                to='people.plan',
            ),
        ),

        # ── Step 7: remaining_sessions is now always set (non-null) ──────────
        migrations.AlterField(
            model_name='studentplan',
            name='remaining_sessions',
            field=models.IntegerField(),
        ),
        migrations.AlterField(
            model_name='studentplan',
            name='total_sessions',
            field=models.PositiveIntegerField(),
        ),
    ]
