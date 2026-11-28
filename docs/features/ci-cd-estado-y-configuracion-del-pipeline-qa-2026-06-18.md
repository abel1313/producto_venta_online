## CI/CD — ESTADO Y CONFIGURACIÓN DEL PIPELINE QA (2026-06-18)

### Archivos de workflow

| Archivo | Dispara en | Qué hace |
|---|---|---|
| `.github/workflows/producto-actions-qa.yml` | `push` a rama `qa` | Build Docker `--configuration=qa` → push a Docker Hub como `front-jade-service:qa` → SSH al VPS → `kubectl rollout restart ... -n qa` |
| `.github/workflows/proyecto-front-actions.yml` | `push` a rama `master` | Build Docker `--configuration=production` → push como `front-jade-service:latest` → SSH → restart en namespace `default` |

### Secrets requeridos en GitHub

**Settings → Secrets and variables → Actions** del repositorio:

| Secret | Qué es |
|---|---|
| `DOCKER_USERNAME` | Usuario de Docker Hub |
| `DOCKER_PASSWORD` | Token de acceso de Docker Hub (no la contraseña) |
| `VPS_HOST` | IP o hostname del servidor VPS de QA |
| `VPS_USER` | Usuario SSH del VPS (probablemente `ubuntu`) |
| `VPS_SSH_KEY` | Clave privada SSH completa (el VPS debe tener la pública en `~/.ssh/authorized_keys`) |

### Cómo verificar qué falló

1. Ir a **GitHub → repositorio → pestaña Actions**
2. Filtrar por rama `qa` o buscar el workflow "Build and Push Docker QA"
3. Clic en el último run → ver qué step falló (Build, Login, Push o Deploy SSH)
4. El log de cada step muestra el error exacto

### Causas más comunes de fallo

- **SSH falla:** el secret `VPS_SSH_KEY` expiró o el IP del VPS cambió → actualizar el secret
- **Docker push falla:** `DOCKER_PASSWORD` es la contraseña de cuenta en vez de un Access Token — Docker Hub requiere un token generado en hub.docker.com → Account Settings → Security → New Access Token
- **`sudo kubectl` falla:** el usuario SSH no tiene passwordless sudo → en el VPS: `echo "ubuntu ALL=(ALL) NOPASSWD: /usr/bin/kubectl" | sudo tee /etc/sudoers.d/kubectl-access`
- **Build Docker falla por memoria:** `ng build` con `--configuration=qa` puede requerir más RAM de la disponible en el runner — poco probable con GitHub-hosted runners (7GB), más común en self-hosted

### ⏳ PENDIENTE — Diagnosticar por qué el workflow no corre automáticamente

El workflow está bien configurado pero no dispara el deploy al hacer push a `qa`.
Para investigar: **GitHub → repositorio → pestaña Actions → "Build and Push Docker QA"** → ver el último run y en qué step falló. Verificar también que los 5 secrets estén configurados en Settings → Secrets and variables → Actions.

### Workaround mientras no hay CI/CD automático

Después de hacer `git push origin qa`, entrar al VPS y correr:
```bash
kubectl rollout restart deployment proyecto-key-front-deployment -n qa
```

---

