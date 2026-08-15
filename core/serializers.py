from rest_framework import serializers
from .models import Speciality, AcademicLevel


class SpecialitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Speciality
        fields = ['id', 'name', 'created_at']
        read_only_fields = ['id', 'created_at']


class AcademicLevelSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicLevel
        fields = ['id', 'name', 'created_at']
        read_only_fields = ['id', 'created_at']
