"""Import every model here so Base.metadata is complete for Alembic."""
from app.models.complaint import Complaint
from app.models.forecast import Forecast
from app.models.password_reset import PasswordReset
from app.models.reading import Reading
from app.models.station import Station
from app.models.user import User

__all__ = ["Complaint", "Forecast", "PasswordReset", "Reading", "Station", "User"]
