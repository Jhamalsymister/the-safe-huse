variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "instance_type" {
  type    = string
  default = "t3.micro"
}

variable "app_name" {
  type    = string
  default = "the-safe-huse"
}

variable "ssh_key_name" {
  type    = string
  default = "the-safe-huse-key"
}
