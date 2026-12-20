!define VOID_CLIENT "Software\Clients\StartMenuInternet\${APP_ID}"
!define VOID_URL "Software\Classes\${APP_ID}.URL"
!macro customInstall
  WriteRegStr SHCTX "${VOID_CLIENT}" "" "${PRODUCT_NAME}"
  WriteRegStr SHCTX "${VOID_CLIENT}\DefaultIcon" "" '"$appExe",0'
  WriteRegStr SHCTX "${VOID_CLIENT}\shell\open\command" "" '"$appExe"'
  WriteRegStr SHCTX "${VOID_CLIENT}\Capabilities" "ApplicationName" "${PRODUCT_NAME}"
  WriteRegStr SHCTX "${VOID_CLIENT}\Capabilities" "ApplicationDescription" "Web browser"
  WriteRegStr SHCTX "${VOID_CLIENT}\Capabilities" "ApplicationIcon" '"$appExe",0'
  WriteRegStr SHCTX "${VOID_CLIENT}\Capabilities\URLAssociations" "http" "${APP_ID}.URL"
  WriteRegStr SHCTX "${VOID_CLIENT}\Capabilities\URLAssociations" "https" "${APP_ID}.URL"
  WriteRegStr SHCTX "${VOID_URL}" "" "${PRODUCT_NAME} URL"
  WriteRegStr SHCTX "${VOID_URL}" "URL Protocol" ""
  WriteRegStr SHCTX "${VOID_URL}\DefaultIcon" "" '"$appExe",0'
  WriteRegStr SHCTX "${VOID_URL}\shell\open\command" "" '"$appExe" -- "%1"'
  WriteRegStr SHCTX "Software\RegisteredApplications" "${APP_ID}" "${VOID_CLIENT}\Capabilities"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
!macro customUnInstall
  DeleteRegValue SHCTX "Software\RegisteredApplications" "${APP_ID}"
  DeleteRegKey SHCTX "${VOID_CLIENT}"
  DeleteRegKey SHCTX "${VOID_URL}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
