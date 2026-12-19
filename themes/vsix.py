"""Small, data-only VS Code extension. No extension host or npm build required."""

from io import BytesIO
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED


def vsix(files, version):
    output = BytesIO()
    with ZipFile(output, "w") as archive:

        def add(name, data):
            archive.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)

        add(
            "[Content_Types].xml",
            """<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="json" ContentType="application/json"/>
  <Default Extension="vsixmanifest" ContentType="text/xml"/>
</Types>""",
        )
        add(
            "extension.vsixmanifest",
            f"""<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="dewmono-themes" Version="{version}" Publisher="dewtools"/>
    <DisplayName>Dew Mono</DisplayName>
    <Description>Six Dew Mono color themes for code and terminals.</Description>
    <Categories>Themes</Categories>
    <Properties><Property Id="Microsoft.VisualStudio.Code.Engine" Value="^1.70.0"/></Properties>
  </Metadata>
  <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
  <Dependencies/>
  <Assets><Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/></Assets>
</PackageManifest>""",
        )
        for path, data in files.items():
            if path.startswith("vscode/"):
                name = path.split("/")[1]
                add("extension/" + (name if name == "package.json" else f"themes/{name}.json"), data)
    return output.getvalue()
