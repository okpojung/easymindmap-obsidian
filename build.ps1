# build.ps1 — npm 없이 동봉한 esbuild 로 빌드한다 (이 PC 는 npm 이 막혀 있다).
#   ./build.ps1          → main.js (플러그인)
#   ./build.ps1 test     → smoke · edits · lang · history 시험을 node 로 실행
#   ./build.ps1 harness  → harness/harness.js (브라우저 시험용)
param([string]$target = 'plugin')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$esb = Join-Path $PSScriptRoot 'tools\esb\package\esbuild.exe'
$common = @('--bundle', '--loader:.txt=text', '--tsconfig=tsconfig.json', '--target=es2020', '--log-level=warning')
switch ($target) {
  # --minify + production React keep main.js under the 5 MB Obsidian Sync limit; the readable source is this repository.
  'plugin'  { & $esb src/main.ts @common '--format=cjs' '--platform=browser' '--external:obsidian' '--external:electron' '--minify' '--define:process.env.NODE_ENV="production"' '--outfile=main.js' }
  'test' {
    $completedSuites = 0
    foreach ($suite in @('smoke', 'edits', 'lang', 'history', 'extendedEdits', 'preferences', 'stylePreservation', 'preferenceQueue', 'creation', 'noteOwnership', 'templateApplication', 'styleCodecV03', 'styleRenderingV03', 'originalPlansV03', 'layoutStyleV03', 'shapeInteriorV03', 'textMetricsV03', 'controllerOriginalV03', 'legacyPlacementV03', 'originalCreationV03', 'nodeBodyV03', 'iconsV03', 'richBlocksV03', 'codeBodyV03', 'htmlPreviewV03', 'resourceIdentityV03', 'nodeResourcePlansV03', 'variablePlansV03', 'nodeIdentityV03', 'variableEvaluationV03', 'nodeNotePlansV03', 'variableConnectionV03', 'noteTagConnectionV03', 'noteTagPanelV03', 'rawLinkPlansV03', 'resourceConnectionV03', 'resourcePanelsV03', 'resourceHostV03', 'sessionHistoryV03', 'historyPanelV03', 'historyConnectionV03', 'viewReloadV03', 'controllerDocumentBoundaryV03', 'resourceDownloadV03', 'centerPlansV03', 'connectorPlansV03', 'connectorPanelV03', 'connectorRenderV03', 'chromeMoreV03', 'connectorControllerV03', 'connectorRendererBoundaryV03', 'noteFontPanelV03', 'attachmentMenuV03', 'toolbarChromeV03', 'selectionRendererV03', 'selectionControllerV03', 'sourceSelectionV03', 'sourceSyncHostV03', 'canvasControlsV03', 'minimapHostV03', 'wheelHostV03', 'defaultNodeNames')) {
      Write-Output "SUITE_START $suite"
      $extra = @()
      if ($suite -eq 'viewReloadV03') { $extra += '--alias:obsidian=./tests/viewHostStub.ts' }
      if ($suite -eq 'sourceSyncHostV03') { $extra += '--alias:obsidian=./tests/sourceSyncHostStub.ts' }
      if ($suite -eq 'lang') { $extra += '--alias:obsidian=./tests/obsidian-lang-stub.ts' }
      & $esb "tests/$suite.ts" @common '--format=cjs' '--platform=node' @extra "--outfile=tests/.$suite.cjs"
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      node --preserve-symlinks --preserve-symlinks-main "tests/.$suite.cjs"
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      $completedSuites++
      Write-Output "SUITE_PASS $suite"
    }
    Write-Output "TEST_SUITES_PASS $completedSuites"
  }
  'harness' { & $esb harness/harness.ts @common '--format=iife' '--platform=browser' '--outfile=harness/harness.js' }
}
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
