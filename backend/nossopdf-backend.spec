# PyInstaller spec: builds dist/nossopdf-backend/nossopdf-backend.exe (one folder, no console).
# Run from the backend folder:  .venv\Scripts\pyinstaller nossopdf-backend.spec --noconfirm
from PyInstaller.utils.hooks import collect_submodules

hiddenimports = collect_submodules("uvicorn") + collect_submodules("app")

a = Analysis(
    ["run.py"],
    pathex=["."],
    hiddenimports=hiddenimports,
    excludes=["tkinter", "pytest", "IPython", "matplotlib", "numpy.tests"],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="nossopdf-backend",
    console=False,
    upx=False,
)
coll = COLLECT(exe, a.binaries, a.datas, name="nossopdf-backend", upx=False)
