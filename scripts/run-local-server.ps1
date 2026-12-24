param(
  [int]$Port = 8090
)

Write-Host "Starting Dar Sarrah local preview server at http://localhost:$Port/frontend/index.html" -ForegroundColor Cyan
python -m http.server $Port
