from django.urls import path

from . import views

urlpatterns = [
    path("vault/", views.vault),
    path("invoices/", views.invoices),
    path("invoices/<int:invoice_id>/", views.invoice),
    path("deposits/unmatched/", views.unmatched_deposits),
    path("pay/<int:invoice_id>/", views.pay),
]
