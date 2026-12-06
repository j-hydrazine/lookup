idf_component_register(SRCS "app_presence.cpp"
    INCLUDE_DIRS "include"
    REQUIRES esp_common
    PRIV_REQUIRES mosaico_module_camera human_face_detect esp_iris esp_timer esp_hw_support)
