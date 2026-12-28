from rest_framework.throttling import AnonRateThrottle


class RegisterThrottle(AnonRateThrottle):
    """Registering a vault is public; this caps how many one client can register."""

    scope = "register"
    rate = "30/hour"
