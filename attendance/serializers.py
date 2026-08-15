from rest_framework import serializers
from .models import Attendance


class AttendanceSerializer(serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    student_level = serializers.SerializerMethodField()
    class_name = serializers.SerializerMethodField()
    class_color = serializers.SerializerMethodField()
    level_display = serializers.SerializerMethodField()
    marked_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Attendance
        fields = [
            'id', 'class_ref', 'class_name', 'class_color', 'level_display',
            'date', 'student', 'student_name', 'student_level',
            'status', 'marked_by', 'marked_by_name', 'created_at',
        ]
        read_only_fields = ['id', 'created_at']

    def get_student_name(self, obj):
        return f"{obj.student.first_name} {obj.student.last_name}"

    def get_student_level(self, obj):
        return obj.student.level

    def get_class_name(self, obj):
        return obj.class_ref.name

    def get_class_color(self, obj):
        return obj.class_ref.color

    def get_level_display(self, obj):
        return obj.class_ref.get_level_display()

    def get_marked_by_name(self, obj):
        return obj.marked_by.email if obj.marked_by else None


class AttendanceRecordSerializer(serializers.Serializer):
    student_id = serializers.IntegerField()
    status = serializers.ChoiceField(choices=['PRESENT', 'ABSENT', 'LATE'])


class MarkAttendanceSerializer(serializers.Serializer):
    class_id = serializers.IntegerField()
    date = serializers.DateField()
    records = AttendanceRecordSerializer(many=True, min_length=1)
