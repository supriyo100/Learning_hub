variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "repository_name" {
  type    = string
  default = "ai-inference-api"
}

variable "pull_account_ids" {
  description = "Other AWS accounts allowed to pull."
  type        = list(string)
  default     = []
}
