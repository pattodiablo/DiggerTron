-- DiggerTron: exporta el vehículo como spritesheet por capas (PNG + JSON) para el juego.
-- Uso: con DiggerTron_vehiculo.aseprite abierto, File > Scripts > exportar_vehiculo
-- (copia este archivo a la carpeta de scripts: File > Scripts > Open Scripts Folder).
local spr = app.activeSprite
if not spr then return app.alert("Abre primero DiggerTron_vehiculo.aseprite") end

local dir = app.fs.filePath(spr.filename)
-- se exporta directo a los assets del juego
local base = app.fs.joinPath(dir, "..", "..", "static", "assets", "vehiculo", "vehiculo")

-- ocultar capas que no van al juego
local hidden = {}
for _, layer in ipairs(spr.layers) do
  if layer.name == "referencia" or layer.name == "guias" then
    hidden[layer] = layer.isVisible
    layer.isVisible = false
  end
end

app.command.ExportSpriteSheet {
  ui = false,
  askOverwrite = false,
  type = SpriteSheetType.ROWS,
  textureFilename = base .. ".png",
  dataFilename = base .. ".json",
  dataFormat = SpriteSheetDataFormat.JSON_HASH,
  filenameFormat = "{layer}_{frame}",
  splitLayers = true,
  listLayers = true,
  listTags = true,
  trim = false,
}

for layer, vis in pairs(hidden) do layer.isVisible = vis end
app.alert("Exportado: vehiculo.png + vehiculo.json")
