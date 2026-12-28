from django.conf import settings
from django.http import FileResponse, Http404
from django.urls import include, path, re_path


def web_app(request):
    """Every page of the web app is the same file; the browser picks the page from the path."""
    index = settings.WEB_APP_DIR / "index.html"
    if not index.exists():
        raise Http404("The web app is not built. Run `npm run build` in frontend/, or use `npm run dev`.")
    return FileResponse(index.open("rb"), content_type="text/html")


urlpatterns = [
    path("api/", include("billing.urls")),
    re_path(r"^(?!api/).*$", web_app),
]
