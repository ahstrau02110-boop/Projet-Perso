# Image du backend : Node 22 + Godot headless (vérification des combats d'arène).
# Construire depuis la racine du projet Godot :
#   docker build -f server/Dockerfile -t vdl-server .
#   docker run -p 8787:8787 -e VDL_SECRET=... -v vdl-data:/data vdl-server
FROM node:22-bookworm-slim
ARG GODOT_VERSION=4.7.2-stable
RUN apt-get update && apt-get install -y --no-install-recommends curl unzip ca-certificates libfontconfig1 \
 && curl -sSL -o /tmp/g.zip "https://github.com/godotengine/godot/releases/download/${GODOT_VERSION}/Godot_v${GODOT_VERSION}_linux.x86_64.zip" \
 && unzip -q /tmp/g.zip -d /tmp && mv /tmp/Godot_v${GODOT_VERSION}_linux.x86_64 /usr/local/bin/godot && rm -rf /tmp/g.zip /var/lib/apt/lists/*
WORKDIR /app
# le vérificateur n'a besoin que des données, scripts et outils (pas des images)
COPY project.godot icon.svg ./
COPY data ./data
COPY scripts ./scripts
COPY tools ./tools
COPY addons ./addons
COPY server ./server
RUN godot --headless --path . --import >/dev/null 2>&1 || true
ENV NODE_ENV=production VDL_PORT=8787 VDL_DB=/data/vdl.sqlite VDL_GODOT=/usr/local/bin/godot VDL_VERIFY=required
EXPOSE 8787
CMD ["node", "--no-warnings", "server/src/main.js"]
