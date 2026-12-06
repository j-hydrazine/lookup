idf_component_register(SRCS "app_motion.c"
    INCLUDE_DIRS "include"
    REQUIRES esp_common
    PRIV_REQUIRES mosaico_module_mgr esp_driver_gpio esp_iris esp_timer esp_hw_support led_strip)
