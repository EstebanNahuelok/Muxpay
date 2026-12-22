from django.urls import path

from . import views

urlpatterns = [
    path("network/", views.network),
    path("vaults/", views.register_vault),
    path("vault/", views.vault),
    path("invoices/", views.invoices),
    path("invoices/<int:invoice_id>/", views.invoice),
    path("deposits/unmatched/", views.unmatched_deposits),
    path("pay/<str:contract_id>/<int:invoice_id>/", views.pay),
]
