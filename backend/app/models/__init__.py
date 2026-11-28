"""Import every model here so Base.metadata is complete for Alembic."""
from app.models.forecast import Forecast
from app.models.password_reset import PasswordReset
from app.models.reading import Reading
from app.models.station import Station
from app.models.user import User

__all__ = ["Forecast", "PasswordReset", "Reading", "Station", "User"]
